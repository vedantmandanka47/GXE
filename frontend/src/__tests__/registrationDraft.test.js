import { expect, it } from 'vitest';
import { registrationDraft } from '../lib/registrationDraft';

const form = { teamName: 'Demo', teamCode: 'GCX-TEST', collegeName: 'GCET' };

it('saves the leader name and clears any old join code', () => {
  expect(registrationDraft({ ...form, teamRole: 'LEADER' })).toMatchObject({
    teamRole: 'LEADER', teamName: 'Demo', teamCode: ''
  });
});

it('saves the member join code and clears any old team name', () => {
  expect(registrationDraft({ ...form, teamRole: 'MEMBER' })).toMatchObject({
    teamRole: 'MEMBER', teamName: '', teamCode: 'GCX-TEST'
  });
});

it('omits undecided team fields, credentials and consent from partial drafts', () => {
  const draft = registrationDraft({ ...form, teamRole: '', password: 'test', consent: true });
  expect(JSON.parse(JSON.stringify(draft))).toEqual({ college: 'GCET' });
});
