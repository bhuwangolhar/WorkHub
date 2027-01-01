import type { TenantHandler } from '../tenancy';
import { listMembersInput, removeMemberInput, updateMemberInput } from './member.schemas';
import { listMembers, removeMember, updateMember } from './member.service';

export const readMembers: TenantHandler = async ({ context, tx, req }) => {
  const { query } = listMembersInput.data(req);
  return { body: await listMembers(tx, context.orgId, query) };
};

export const changeMember: TenantHandler = async ({ context, tx, req }) => {
  const { params, body } = updateMemberInput.data(req);
  return { body: await updateMember(tx, context, params.memberId, body) };
};

export const deleteMember: TenantHandler = async ({ context, tx, req }) => {
  const { params } = removeMemberInput.data(req);
  await removeMember(tx, context, params.memberId);
  return { status: 204 };
};
