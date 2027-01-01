import type { DirectoryItem, Profile } from '@workhub/shared';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { failure, fakeApi, json, ORG_ID, signedIn } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const ORG = `/api/v1/orgs/${ORG_ID}`;
const MEMBER = '3f0c1c6e-1111-4a2b-9c3d-000000000002';
const DIRECTORY = `GET ${ORG}/directory?page=1&pageSize=20`;
const PROFILE = `${ORG}/members/${MEMBER}/profile`;

const person = (extra: Partial<DirectoryItem> = {}): DirectoryItem => ({
  memberId: MEMBER,
  fullName: 'Ravi',
  email: 'ravi@acme.example',
  jobTitle: 'Engineer',
  departmentName: 'Engineering',
  managerName: null,
  canViewProfile: true,
  ...extra,
});

const profile = (editable: Profile['editable']): Profile => ({
  ...person(),
  departmentId: null,
  departmentName: null,
  managerMemberId: null,
  phone: null,
  dateOfJoining: null,
  employmentType: null,
  editable,
});

const directory = (items: DirectoryItem[]) => () =>
  json(200, { items, page: 1, pageSize: 20, total: items.length });

const base = () => ({
  ...signedIn(['leave:apply']),
  [`GET ${ORG}/departments`]: () => json(200, { items: [] }),
  [DIRECTORY]: directory([person()]),
});

describe('directory', () => {
  it('links only to profiles the person may open', async () => {
    fakeApi({
      ...base(),
      [DIRECTORY]: directory([
        person(),
        person({
          memberId: '3f0c1c6e-1111-4a2b-9c3d-000000000003',
          fullName: 'Meera',
          email: 'meera@acme.example',
          canViewProfile: false,
        }),
      ]),
    });
    renderApp(`/app/${ORG_ID}/directory`);

    expect(await screen.findByRole('link', { name: 'Ravi' })).toBeTruthy();
    expect(screen.getByText('Meera')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Meera' })).toBeNull();
  });
});

describe('profile', () => {
  const open = () => renderApp(`/app/${ORG_ID}/directory/${MEMBER}`);

  it('offers only the phone number to its owner, and sends only that', async () => {
    const calls = fakeApi({
      ...base(),
      [`GET ${PROFILE}`]: () => json(200, profile('phone')),
      [`PATCH ${PROFILE}`]: () => json(200, { ...profile('phone'), phone: '+91 98765 43210' }),
    });
    open();

    fireEvent.change(await screen.findByLabelText('Phone'), {
      target: { value: '+91 98765 43210' },
    });
    expect(screen.queryByLabelText('Job title')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => {
      expect(calls.find((call) => call.key.startsWith('PATCH'))?.body).toEqual({
        phone: '+91 98765 43210',
      });
    });
  });

  it('sends null to clear a field and leaves the others out', async () => {
    const calls = fakeApi({
      ...base(),
      [`GET ${PROFILE}`]: () => json(200, profile('all')),
      [`PATCH ${PROFILE}`]: () => json(200, { ...profile('all'), jobTitle: null }),
    });
    open();

    fireEvent.change(await screen.findByLabelText('Job title'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    await waitFor(() => {
      expect(calls.find((call) => call.key.startsWith('PATCH'))?.body).toEqual({ jobTitle: null });
    });
  });

  it('shows why a profile cannot be opened', async () => {
    fakeApi({
      ...base(),
      [`GET ${PROFILE}`]: () => failure(403, 'FORBIDDEN', 'You cannot view this profile'),
    });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe('You cannot view this profile');
  });
});

describe('departments screen', () => {
  const department = {
    id: '3f0c1c6e-1111-4a2b-9c3d-000000000009',
    name: 'Engineering',
    headMemberId: null,
    headName: null,
    memberCount: 2,
  };

  it('creates a department and shows a taken name on the field', async () => {
    const calls = fakeApi({
      ...signedIn(['departments:manage']),
      [`GET ${ORG}/departments`]: () => json(200, { items: [department] }),
      [DIRECTORY]: directory([person()]),
      [`POST ${ORG}/departments`]: () =>
        failure(409, 'DEPARTMENT_EXISTS', 'A department with this name already exists'),
    });
    renderApp(`/app/${ORG_ID}/departments`);

    fireEvent.click(await screen.findByRole('button', { name: 'New department' }));
    fireEvent.change(await screen.findByLabelText('Name'), {
      target: { value: 'Engineering' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save department' }));

    expect((await screen.findByRole('alert')).textContent).toContain('already exists');
    expect(calls.find((call) => call.key.startsWith('POST /api/v1/orgs'))?.body).toEqual({
      name: 'Engineering',
      headMemberId: null,
    });
  });
});
