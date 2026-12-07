import assert from 'node:assert/strict';
import test from 'node:test';
import { UserService } from '../src/modules/users/user.service';

test('profiles do not invent followers, a display name, or a district', () => {
  const users = new UserService();
  const profile = users.getProfile('member-1');

  assert.equal(profile.displayName, '');
  assert.notEqual(profile.displayName, 'LifeNest Member');
  assert.equal(profile.followers, 0);
  assert.equal(profile.activeSubscribers, 0);
  assert.equal(profile.primaryDistrict, null);
  assert.deepEqual(profile.districtMemberships, []);
  assert.equal(profile.onboarding.districtSelected, false);
  assert.equal(profile.roles.includes('creator'), false);
});

test('district choice is stored without social proof', () => {
  const users = new UserService();
  const saved = users.selectDistrict('member-1', 'thrivemen', ['fitness']);

  assert.equal(saved.primaryDistrict, 'thrivemen');
  assert.equal(saved.followers, 0);
  assert.equal(saved.activeSubscribers, 0);
  assert.equal(saved.districtMemberships[0]?.district, 'thrivemen');
  assert.deepEqual(saved.districtMemberships[0]?.interests, ['fitness']);
  assert.equal(saved.onboarding.districtSelected, true);
  assert.equal(saved.roles.includes('creator'), false);
});

test('unpaid creator rental does not grant the creator role', () => {
  const users = new UserService();
  users.selectDistrict('member-1', 'vively');

  assert.throws(
    () => users.rentCreatorRoom('member-1', { district: 'vively' }),
    /settled payment reference/,
  );

  const profile = users.getProfile('member-1');
  assert.equal(profile.roles.includes('creator'), false);
  assert.equal(profile.roomsOwned, 0);
  assert.deepEqual(profile.creatorRoomRentals, []);
});
