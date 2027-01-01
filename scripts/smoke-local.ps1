param(
  [string]$ApiUrl = 'http://localhost:3000',
  [string]$WebUrl = 'http://localhost:8080'
)

$ErrorActionPreference = 'Stop'
$script:failures = 0

function Assert-That {
  param([bool]$Condition, [string]$Message)
  if ($Condition) {
    Write-Host "ok    $Message"
  } else {
    Write-Host "FAIL  $Message" -ForegroundColor Red
    $script:failures++
  }
}

function Get-StatusCode {
  param([string]$Url)
  try {
    return [int](Invoke-WebRequest -UseBasicParsing -Uri $Url).StatusCode
  } catch {
    if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
    return 0
  }
}

function Get-EnvValue {
  param([string]$Name, [string]$Default)
  $envFile = Join-Path $PSScriptRoot '..\.env'
  if (Test-Path $envFile) {
    $line = Select-String -Path $envFile -Pattern "^$Name=(.*)$" | Select-Object -First 1
    if ($line) { return $line.Matches[0].Groups[1].Value.Trim() }
  }
  return $Default
}

foreach ($service in 'postgres', 'api', 'web') {
  $id = docker compose ps -q $service
  $health = if ($id) { docker inspect --format '{{.State.Health.Status}}' $id } else { 'missing' }
  Assert-That ($health -eq 'healthy') "$service container is healthy"
}

$api = Invoke-WebRequest -UseBasicParsing -Uri "$ApiUrl/api/health"
Assert-That ($api.StatusCode -eq 200) 'API /api/health returns 200 directly'
Assert-That ($api.Headers['X-Request-Id'] -match '^[0-9a-f-]{36}$') 'API sets an X-Request-Id'

$proxied = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/health"
Assert-That ((($proxied.Content | ConvertFrom-Json).status) -eq 'ok') 'web proxies /api/health to the API'

$ready = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/ready"
Assert-That ((($ready.Content | ConvertFrom-Json).status) -eq 'ready') 'web proxies /api/ready to the API'

Assert-That ((Get-StatusCode "$WebUrl/api/nope") -eq 404) 'unknown API route returns 404 through web'

$page = Invoke-WebRequest -UseBasicParsing -Uri $WebUrl
Assert-That ($page.StatusCode -eq 200 -and $page.Content -match 'WorkHub') 'web serves the HTML page'
Assert-That ($page.Headers['X-Content-Type-Options'] -eq 'nosniff') 'web sets security headers'

$spa = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/members"
Assert-That ($spa.StatusCode -eq 200 -and $spa.Content -match 'WorkHub') 'web falls back to index.html for client routes'

foreach ($service in 'api', 'web') {
  $uid = (docker compose exec -T $service id -u | Out-String).Trim()
  Assert-That ($uid -ne '0') "$service container runs as non-root (uid $uid)"
}

$pgUser = Get-EnvValue 'POSTGRES_USER' 'work-hub'
$pgDb = Get-EnvValue 'POSTGRES_DB' 'work-hub'
$pgVersion = (docker compose exec -T postgres psql -U $pgUser -d $pgDb -tAc 'show server_version' | Out-String).Trim()
Assert-That ($pgVersion -like '18.*') "postgres runs version 18 ($pgVersion)"
$pgData = (docker compose exec -T postgres psql -U $pgUser -d $pgDb -tAc 'show data_directory' | Out-String).Trim()
Assert-That ($pgData -eq '/var/lib/postgresql/18/docker') "postgres data directory sits under the mounted volume ($pgData)"

$readyBody = $ready.Content | ConvertFrom-Json
Assert-That ($readyBody.checks.database -eq 'ok') 'readiness includes a passing database check'

$migrations = (docker compose exec -T postgres psql -U $pgUser -d $pgDb -tAc 'select count(*) from drizzle.__drizzle_migrations' | Out-String).Trim()
Assert-That ([int]$migrations -ge 2) "migrations are applied ($migrations)"

docker compose exec -T api node dist/seed.js | Out-Null
Assert-That ($LASTEXITCODE -eq 0) 'seed runs inside the api container'
$seed = (docker compose exec -T postgres psql -U $pgUser -d $pgDb -tAc 'select value from app_metadata where key = ''seed.version''' | Out-String).Trim()
Assert-That ($seed -eq '1') "seed row exists ($seed)"

$register = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/register"
Assert-That ($register.Content -match 'WorkHub') 'the registration page is served'

$asset = [regex]::Match($page.Content, '/assets/[^"]+\.js').Value
Assert-That ($asset.Length -gt 0) 'index.html references a built JS bundle'
$js = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl$asset"
Assert-That ($js.StatusCode -eq 200 -and $js.Headers['Cache-Control'] -match 'immutable') 'hashed assets are cached as immutable'
Assert-That ((Get-StatusCode "$WebUrl/assets/missing.js") -eq 404) 'a missing asset returns 404, not index.html'

$spec = (Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/openapi.json").Content | ConvertFrom-Json
Assert-That ($spec.openapi -eq '3.1.0') 'OpenAPI document is served'
$docs = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/docs/"
Assert-That ($docs.Content -match 'swagger-ui') 'Swagger UI is served'
$meta = (Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/v1/system/metadata/seed.version").Content | ConvertFrom-Json
Assert-That ($meta.value -eq '1') 'typed example endpoint returns the seeded value'
Assert-That ((Get-StatusCode "$WebUrl/api/v1/system/metadata/nope") -eq 400) 'invalid params are rejected with 400'

# --- Auth ---
function Invoke-Auth {
  param([string]$Path, [string]$Method = 'Post', [hashtable]$Body, [string]$Cookie, [string]$Token)
  $headers = @{ 'X-Requested-With' = 'smoke' }
  if ($Token) { $headers['Authorization'] = "Bearer $Token" }
  $session = New-Object Microsoft.PowerShell.Commands.WebRequestSession
  if ($Cookie) {
    # Added by hand because .NET will not send a Secure cookie over plain http.
    $item = New-Object System.Net.Cookie('wh_refresh', $Cookie, '/api/v1/auth')
    $session.Cookies.Add([Uri]("$WebUrl/api/v1/auth/refresh"), $item)
  }
  $request = @{
    Uri = "$WebUrl/api/v1/auth/$Path"; Method = $Method; Headers = $headers
    WebSession = $session; UseBasicParsing = $true
  }
  if ($Body) {
    $request['Body'] = ($Body | ConvertTo-Json)
    $request['ContentType'] = 'application/json'
  }
  try {
    $response = Invoke-WebRequest @request
    $newCookie = [regex]::Match([string]$response.Headers['Set-Cookie'], 'wh_refresh=([^;,]*)').Groups[1].Value
    $data = if ($response.Content) { $response.Content | ConvertFrom-Json } else { $null }
    return @{ Status = [int]$response.StatusCode; Data = $data; Cookie = $newCookie }
  } catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    return @{ Status = $status; Data = $null; Cookie = '' }
  }
}

$login = Invoke-Auth 'login' -Body @{ email = 'owner@acme.example'; password = 'workhub-demo-2026' }
Assert-That ($login.Status -eq 200) 'seeded demo owner can sign in'
Assert-That ($login.Cookie.Length -ge 40) 'sign-in sets a refresh cookie'

$me = Invoke-Auth 'me' -Method 'Get' -Token $login.Data.accessToken
Assert-That ($me.Data.memberships[0].orgSlug -eq 'acme') 'me returns the Acme membership'

$rotated = Invoke-Auth 'refresh' -Cookie $login.Cookie
Assert-That ($rotated.Status -eq 200 -and $rotated.Cookie -ne $login.Cookie) 'refresh rotates the cookie'
Assert-That ((Invoke-Auth 'refresh' -Cookie $login.Cookie).Status -eq 401) 'the old refresh cookie is rejected'

Assert-That ((Invoke-Auth 'logout' -Cookie $rotated.Cookie).Status -eq 204) 'logout succeeds'
Assert-That ((Invoke-Auth 'refresh' -Cookie $rotated.Cookie).Status -eq 401) 'logout revokes the session'

$wrong = Invoke-Auth 'login' -Body @{ email = 'owner@acme.example'; password = 'wrong-password' }
Assert-That ($wrong.Status -eq 401) 'a wrong password is rejected'

# --- Tenant access ---
function Invoke-Api {
  param([string]$Path, [string]$Token, [string]$Method = 'Get', [hashtable]$Body)
  $request = @{
    Uri = "$WebUrl/api/v1/$Path"; Method = $Method; UseBasicParsing = $true
    Headers = @{ Authorization = "Bearer $Token" }
  }
  if ($Body) {
    $request['Body'] = ($Body | ConvertTo-Json)
    $request['ContentType'] = 'application/json'
  }
  try {
    $response = Invoke-WebRequest @request
    return @{ Status = [int]$response.StatusCode; Data = ($response.Content | ConvertFrom-Json) }
  } catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    return @{ Status = $status; Data = $null }
  }
}

function Get-DemoToken {
  param([string]$Email)
  return (Invoke-Auth 'login' -Body @{ email = $Email; password = 'workhub-demo-2026' }).Data.accessToken
}

$acmeOwner = Get-DemoToken 'owner@acme.example'
$acmeEmployee = Get-DemoToken 'employee@acme.example'
$globexOwner = Get-DemoToken 'owner@globex.example'
$acmeId = (Invoke-Api 'me/orgs' $acmeOwner).Data.organizations[0].orgId
$globexId = (Invoke-Api 'me/orgs' $globexOwner).Data.organizations[0].orgId

Assert-That ((Invoke-Api "orgs/$acmeId" $acmeOwner).Data.role -eq 'owner') 'owner reads their organization'
Assert-That ((Invoke-Api "orgs/$globexId" $acmeOwner).Status -eq 404) "another tenant's organization is 404"
$denied = Invoke-Api "orgs/$acmeId" $acmeEmployee -Method 'Patch' -Body @{ name = 'Nope' }
Assert-That ($denied.Status -eq 403) 'an employee cannot change settings'
$allowed = Invoke-Api "orgs/$acmeId" $acmeOwner -Method 'Patch' -Body @{ name = 'Acme Corp' }
Assert-That ($allowed.Status -eq 200) 'the owner can change settings'

# --- Invitations and members ---
function Invoke-Accept {
  param([hashtable]$Body)
  $response = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/v1/invitations/accept" `
    -Method Post -Headers @{ 'X-Requested-With' = 'smoke' } -ContentType 'application/json' `
    -Body ($Body | ConvertTo-Json)
  return $response.Content | ConvertFrom-Json
}

$inviteEmail = "smoke-$([guid]::NewGuid().ToString('N').Substring(0, 12))@example.com"
$invite = Invoke-Api "orgs/$acmeId/invitations" $acmeOwner -Method 'Post' `
  -Body @{ email = $inviteEmail; role = 'employee' }
Assert-That ($invite.Status -eq 201) 'the owner can invite by email'
Assert-That ($invite.Data.emailSent -eq $true) 'the invitation email was handed to Mailpit'

$mailUrl = 'http://localhost:' + (Get-EnvValue 'MAILPIT_UI_PORT' '8025')
$mail = (Invoke-WebRequest -UseBasicParsing -Uri "$mailUrl/api/v1/search?query=to:$inviteEmail").Content |
  ConvertFrom-Json
Assert-That ($mail.messages_count -eq 1) 'Mailpit received the invitation'

$inviteToken = ($invite.Data.inviteUrl -split '#token=')[1]
$joined = Invoke-Accept @{ token = $inviteToken; fullName = 'Smoke Test'; password = 'smoke-test-password' }
Assert-That ($joined.orgId -eq $acmeId) 'a new user can accept the invitation'

$found = Invoke-Api "orgs/$acmeId/members?search=$inviteEmail" $acmeOwner
Assert-That ($found.Data.total -eq 1) 'the new member is in the list'
$newId = $found.Data.items[0].id

$forbidden = Invoke-Api "orgs/$acmeId/members" $acmeEmployee
Assert-That ($forbidden.Status -eq 403) 'an employee cannot list members'
$foreign = Invoke-Api "orgs/$globexId/members/$newId" $globexOwner -Method 'Delete'
Assert-That ($foreign.Status -eq 404) 'another tenant cannot remove the member'
$removed = Invoke-Api "orgs/$acmeId/members/$newId" $acmeOwner -Method 'Delete'
Assert-That ($removed.Status -eq 204) 'the owner can remove the member'

# --- Departments, profiles and directory ---
$departmentName = "Smoke $([guid]::NewGuid().ToString('N').Substring(0, 8))"
$department = Invoke-Api "orgs/$acmeId/departments" $acmeOwner -Method 'Post' `
  -Body @{ name = $departmentName }
Assert-That ($department.Status -eq 201) 'the owner can create a department'

$directory = Invoke-Api "orgs/$acmeId/directory?search=employee@acme.example" $acmeEmployee
Assert-That ($directory.Data.total -eq 1) 'any member can search the directory'
$employeeId = $directory.Data.items[0].memberId

$assigned = Invoke-Api "orgs/$acmeId/members/$employeeId/profile" $acmeOwner -Method 'Patch' `
  -Body @{ departmentId = $department.Data.id }
Assert-That ($assigned.Data.departmentName -eq $departmentName) 'a member can be assigned to it'

$foreignProfile = Invoke-Api "orgs/$globexId/members/$employeeId/profile" $globexOwner
Assert-That ($foreignProfile.Status -eq 404) 'another tenant cannot read the profile'

$deleted = Invoke-Api "orgs/$acmeId/departments/$($department.Data.id)" $acmeOwner -Method 'Delete'
Assert-That ($deleted.Status -eq 204) 'the department can be deleted'

# --- Roles and permissions ---
$roles = (Invoke-Api "orgs/$acmeId/roles" $acmeOwner).Data.items
$ownerRole = $roles | Where-Object { $_.name -eq 'owner' }
$employeeRole = $roles | Where-Object { $_.name -eq 'employee' }
Assert-That ($roles.Count -eq 4) 'the owner can read the four roles'

$refused = Invoke-Api "orgs/$acmeId/roles" $acmeEmployee
Assert-That ($refused.Status -eq 403) 'an employee cannot read roles'
$locked = Invoke-Api "orgs/$acmeId/roles/$($ownerRole.id)/permissions" $acmeOwner -Method 'Put' `
  -Body @{ permissions = @() }
Assert-That ($locked.Status -eq 403) 'the owner role cannot be changed'

$employeePath = "orgs/$acmeId/roles/$($employeeRole.id)/permissions"
$original = @($employeeRole.permissions)
$granted = Invoke-Api $employeePath $acmeOwner -Method 'Put' `
  -Body @{ permissions = $original + 'members:read' }
Assert-That ($granted.Status -eq 200) 'the owner can change a role'
$allowed = Invoke-Api "orgs/$acmeId/members" $acmeEmployee
Assert-That ($allowed.Status -eq 200) 'the new permission applies on the next request'
$restored = Invoke-Api $employeePath $acmeOwner -Method 'Put' -Body @{ permissions = $original }
Assert-That ($restored.Status -eq 200) 'the role is put back'

# --- Audit log ---
$entries = Invoke-Api "orgs/$acmeId/audit-logs?action=role.permissions_changed" $acmeOwner
Assert-That ($entries.Data.total -ge 1) 'the role changes above are in the audit log'
$deletions = Invoke-Api "orgs/$acmeId/audit-logs?action=department.deleted" $acmeOwner
Assert-That ($deletions.Data.total -ge 1) 'the department deletion is in the audit log'
$noAudit = Invoke-Api "orgs/$acmeId/audit-logs" $acmeEmployee
Assert-That ($noAudit.Status -eq 403) 'an employee cannot read the audit log'

$pgOwner = Get-EnvValue 'POSTGRES_USER' 'work-hub'
if (Get-Command docker -ErrorAction SilentlyContinue) {
  $canRewrite = (docker compose exec -T postgres psql -U $pgOwner -d (Get-EnvValue 'POSTGRES_DB' 'work-hub') -tAc "select has_table_privilege('workhub_app', 'audit_logs', 'UPDATE') or has_table_privilege('workhub_app', 'audit_logs', 'DELETE')" | Out-String).Trim()
  Assert-That ($canRewrite -eq 'f') 'the app role cannot rewrite the audit log'
}

# --- Attendance ---
# A session is one per day, so on a second run today these answer 409 instead.
$started = Invoke-Api "orgs/$acmeId/attendance/check-in" $acmeEmployee -Method 'Post' -Body @{}
Assert-That (@(201, 409) -contains $started.Status) 'an employee can check in'
$ended = Invoke-Api "orgs/$acmeId/attendance/check-out" $acmeEmployee -Method 'Post' -Body @{}
Assert-That (@(200, 409) -contains $ended.Status) 'and check out'
$again = Invoke-Api "orgs/$acmeId/attendance/check-in" $acmeEmployee -Method 'Post' -Body @{}
Assert-That ($again.Status -eq 409) 'a second session on the same day is refused'

$mine = Invoke-Api "orgs/$acmeId/attendance" $acmeEmployee
Assert-That ($mine.Data.total -ge 1) 'the employee sees their own attendance'
$everyone = Invoke-Api "orgs/$acmeId/attendance?scope=all" $acmeEmployee
Assert-That ($everyone.Status -eq 403) 'an employee cannot see everyone'
$month = $mine.Data.items[0].workDate.Substring(0, 7)
$report = Invoke-Api "orgs/$acmeId/attendance/report?month=$month&scope=all" $acmeOwner
Assert-That ($report.Data.items.Count -ge 1) 'the owner gets the monthly report'
$csv = Invoke-WebRequest -UseBasicParsing -Uri "$WebUrl/api/v1/orgs/$acmeId/attendance/report.csv?month=$month&scope=all" `
  -Headers @{ Authorization = "Bearer $acmeOwner" }
Assert-That ("$($csv.Headers['Content-Type'])" -match 'text/csv') 'the report downloads as CSV'
$foreignAttendance = Invoke-Api "orgs/$acmeId/attendance?scope=all" $globexOwner
Assert-That ($foreignAttendance.Status -eq 404) 'another tenant cannot read attendance'

# --- Leave configuration ---
$types = Invoke-Api "orgs/$acmeId/leave-types" $acmeEmployee
Assert-That ($types.Data.items.Count -ge 3) 'an employee can read the leave types'
$balances = Invoke-Api "orgs/$acmeId/leave-balances" $acmeEmployee
Assert-That ($balances.Data.items.Count -ge 3) 'and their own balances'
$leaveYear = $balances.Data.year

$holidayDate = "$($leaveYear + 5)-06-15"
$holiday = Invoke-Api "orgs/$acmeId/holidays" $acmeOwner -Method 'Post' `
  -Body @{ date = $holidayDate; name = 'Smoke holiday' }
Assert-That ($holiday.Status -eq 201) 'the owner can add a holiday'
$duplicate = Invoke-Api "orgs/$acmeId/holidays" $acmeOwner -Method 'Post' `
  -Body @{ date = $holidayDate; name = 'Again' }
Assert-That ($duplicate.Status -eq 409) 'a second holiday on one date is refused'
$gone = Invoke-Api "orgs/$acmeId/holidays/$($holiday.Data.id)" $acmeOwner -Method 'Delete'
Assert-That ($gone.Status -eq 204) 'and remove it'

$allocated = Invoke-Api "orgs/$acmeId/leave-balances/allocate" $acmeOwner -Method 'Post' `
  -Body @{ year = $leaveYear }
Assert-That ($allocated.Status -eq 200) 'balances can be allocated again safely'
$notAllowed = Invoke-Api "orgs/$acmeId/holidays" $acmeEmployee -Method 'Post' `
  -Body @{ date = $holidayDate; name = 'Mine' }
Assert-That ($notAllowed.Status -eq 403) 'an employee cannot add holidays'
$foreignLeave = Invoke-Api "orgs/$acmeId/leave-types" $globexOwner
Assert-That ($foreignLeave.Status -eq 404) 'another tenant cannot read leave setup'

# --- Leave requests ---
# Applied, approved and cancelled again, so the script can be run repeatedly.
$start = Get-Date -Year ($leaveYear + 1) -Month 11 -Day 10
while ($start.DayOfWeek -eq 'Saturday' -or $start.DayOfWeek -eq 'Sunday') { $start = $start.AddDays(1) }
$leaveDate = $start.ToString('yyyy-MM-dd')
$null = Invoke-Api "orgs/$acmeId/leave-balances/allocate" $acmeOwner -Method 'Post' `
  -Body @{ year = $leaveYear + 1 }
$casual = (Invoke-Api "orgs/$acmeId/leave-types" $acmeEmployee).Data.items |
  Where-Object { $_.name -eq 'Casual' }
$application = @{ leaveTypeId = $casual.id; startDate = $leaveDate; endDate = $leaveDate; reason = 'Smoke test' }

$applied = Invoke-Api "orgs/$acmeId/leave-requests" $acmeEmployee -Method 'Post' -Body $application
Assert-That ($applied.Status -eq 201) 'an employee can apply for leave'
$clash = Invoke-Api "orgs/$acmeId/leave-requests" $acmeEmployee -Method 'Post' -Body $application
Assert-That ($clash.Status -eq 409) 'an overlapping request is refused'
$requestPath = "orgs/$acmeId/leave-requests/$($applied.Data.id)"
$selfApproval = Invoke-Api "$requestPath/approve" $acmeEmployee -Method 'Post' -Body @{}
Assert-That ($selfApproval.Status -eq 403) 'nobody approves their own leave'
$approved = Invoke-Api "$requestPath/approve" $acmeOwner -Method 'Post' -Body @{}
Assert-That ($approved.Data.status -eq 'approved') 'the owner can approve it'
$foreignRequest = Invoke-Api $requestPath $globexOwner
Assert-That ($foreignRequest.Status -eq 404) 'another tenant cannot see the request'
$cancelled = Invoke-Api "$requestPath/cancel" $acmeEmployee -Method 'Post' -Body @{}
Assert-That ($cancelled.Data.status -eq 'cancelled') 'the employee can cancel future leave'

if ($script:failures -gt 0) {
  Write-Host "$($script:failures) check(s) failed" -ForegroundColor Red
  exit 1
}
Write-Host 'All smoke checks passed' -ForegroundColor Green