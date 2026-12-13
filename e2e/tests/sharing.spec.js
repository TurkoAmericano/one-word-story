import fs from 'fs';
import { test, expect } from './fixtures.js';
import { loginUserViaAPI } from './utils/auth.js';
import { addParticipant, addWord, createTestStory, createTestUser, getParticipants } from './utils/database.js';

const tokenFor = async (request, user) => {
  const response = await request.post('/api/auth/login', { data: { email: user.email, password: user.password } });
  return { Authorization: `Bearer ${(await response.json()).token}` };
};

const createFinishedStory = async (db, user1, user2, title = 'Finished Story') => {
  const story = await createTestStory(user1.id, title);
  await addParticipant(story.id, user2.id, 1);
  await addWord(story.id, user1.id, 'Once', 0);
  await addWord(story.id, user2.id, 'upon', 1);
  await db.query('UPDATE stories SET is_ended = TRUE, ended_at = NOW(), ended_by = $1 WHERE id = $2', [user1.id, story.id]);
  return story;
};

test.describe('Invite links', () => {
  test('let a new person sign up and join the story', async ({ page, browser, verifiedUser }) => {
    const story = await createTestStory(verifiedUser.id, 'Group Chat Story');
    await loginUserViaAPI(page, verifiedUser);
    await page.goto(`/story/${story.id}`);
    await page.click('button:has-text("Get Invite Link")');
    const link = await page.getByLabel('Invite link').inputValue();

    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    await guest.goto(link);
    await expect(guest.locator('.auth-card')).toContainText(verifiedUser.username);
    // The title is only shown after joining
    await expect(guest.locator('body')).not.toContainText('Group Chat Story');
    await guest.click('text=Sign Up to Join');
    await guest.fill('#email', 'guest@test.com');
    await guest.fill('#username', 'guestuser');
    await guest.fill('#password', 'password123');
    await guest.fill('#confirmPassword', 'password123');
    await guest.click('button[type="submit"]');
    await expect(guest).toHaveURL(/\/join\//);
    await guest.click('button:has-text("Join the Story")');
    await expect(guest).toHaveURL(new RegExp(`/story/${story.id}`));
    expect(await getParticipants(story.id)).toHaveLength(2);
    await guestContext.close();
  });

  test('work for someone who logs in, and joining twice changes nothing', async ({ page, request, twoUsers }) => {
    const { user1, user2 } = twoUsers;
    const story = await createTestStory(user1.id);
    const response = await request.post(`/api/stories/${story.id}/invite-link`, { headers: await tokenFor(request, user1) });
    const { inviteToken } = await response.json();

    await page.goto(`/join/${inviteToken}`);
    await page.click('text=I Have an Account');
    await page.fill('#email', user2.email);
    await page.fill('#password', user2.password);
    await page.click('button[type="submit"]');
    await page.click('button:has-text("Join the Story")');
    await expect(page).toHaveURL(new RegExp(`/story/${story.id}`));

    await page.goto(`/join/${inviteToken}`);
    await page.click('button:has-text("Join the Story")');
    await expect(page).toHaveURL(new RegExp(`/story/${story.id}`));
    expect(await getParticipants(story.id)).toHaveLength(2);
  });

  test('give people who join at the same moment different turns', async ({ request, verifiedUser }) => {
    const story = await createTestStory(verifiedUser.id);
    const response = await request.post(`/api/stories/${story.id}/invite-link`, { headers: await tokenFor(request, verifiedUser) });
    const { inviteToken } = await response.json();
    const headers = [];
    for (let i = 0; i < 5; i += 1) {
      const user = await createTestUser({ email: `joiner${i}@test.com`, username: `joiner${i}` });
      headers.push(await tokenFor(request, { ...user, password: 'password123' }));
    }
    const joins = await Promise.all(headers.map((h) => request.post(`/api/invites/${inviteToken}/join`, { headers: h })));
    expect(joins.map((join) => join.status())).toEqual([200, 200, 200, 200, 200]);
    expect((await getParticipants(story.id)).map((p) => p.turn_order)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test('stop working once turned off, and cannot be made by outsiders', async ({ page, request, twoUsers }) => {
    const { user1, user2 } = twoUsers;
    const story = await createTestStory(user1.id);
    const outsider = await tokenFor(request, user2);
    expect((await request.post(`/api/stories/${story.id}/invite-link`, { headers: outsider })).status()).toBe(403);

    await loginUserViaAPI(page, user1);
    await page.goto(`/story/${story.id}`);
    await page.click('button:has-text("Get Invite Link")');
    const link = await page.getByLabel('Invite link').inputValue();
    const token = link.split('/').pop();
    expect((await request.delete(`/api/stories/${story.id}/invite-link`, { headers: outsider })).status()).toBe(403);

    page.once('dialog', (dialog) => dialog.accept());
    await page.click('text=Turn off this link');
    await expect(page.locator('button:has-text("Get Invite Link")')).toBeVisible();
    expect((await request.post(`/api/invites/${token}/join`, { headers: outsider })).status()).toBe(404);
    await page.goto(link);
    await expect(page.locator('.error')).toContainText('no longer active');
  });
});

test.describe('Finished stories', () => {
  test('can be downloaded as a picture and copied by any participant', async ({ page, context, twoUsers, db }) => {
    const { user1, user2 } = twoUsers;
    const story = await createFinishedStory(db, user1, user2, 'Picture Story');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await loginUserViaAPI(page, user2);
    await page.goto(`/story/${story.id}`);

    const downloading = page.waitForEvent('download');
    await page.click('button:has-text("Download Picture")');
    const download = await downloading;
    expect(download.suggestedFilename()).toBe('one-word-story.png');
    const file = fs.readFileSync(await download.path());
    expect(file.subarray(1, 4).toString()).toBe('PNG');
    expect(file.readUInt32BE(16)).toBe(1080);

    await page.click('button:has-text("Copy Text")');
    await expect(page.locator('button:has-text("Copied!")')).toBeVisible();
    // Windows changes the line endings
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.replace(/\r\n/g, '\n')).toBe('Picture Story\n\nOnce upon');
  });
});

test.describe('Abuse limits', () => {
  test('invitations can no longer be sent by email', async ({ request, verifiedUser }) => {
    const story = await createTestStory(verifiedUser.id);
    const response = await request.post('/api/invitations', {
      headers: await tokenFor(request, verifiedUser),
      data: { storyId: story.id, emails: ['someone@test.com'] },
    });
    expect(response.status()).toBe(404);
  });

  test('sign-ups stop at the daily limit', async ({ page, db }) => {
    await db.query(
      `INSERT INTO users (email, username, password_hash)
       SELECT 'bulk' || n || '@test.com', 'bulk' || n, 'x' FROM generate_series(1, 200) n`
    );
    await page.goto('/register');
    await page.fill('#email', 'late@test.com');
    await page.fill('#username', 'lateuser');
    await page.fill('#password', 'password123');
    await page.fill('#confirmPassword', 'password123');
    await page.click('button[type="submit"]');
    await expect(page.locator('.error')).toContainText('full for today');

    await db.query("UPDATE users SET created_at = NOW() - INTERVAL '25 hours' WHERE email = 'bulk1@test.com'");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/dashboard/);
  });
});
