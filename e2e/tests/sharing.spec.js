import { test, expect } from './fixtures.js';
import { loginUserViaAPI } from './utils/auth.js';
import { addParticipant, addWord, createTestStory, createTestUser, getParticipants } from './utils/database.js';

const API = process.env.API_URL || 'http://localhost:3000';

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
    await expect(guest.locator('.auth-card')).toContainText('Group Chat Story');
    await expect(guest.locator('.auth-card')).toContainText(verifiedUser.username);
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
    const joins = await Promise.all(headers.map((h) => request.post(`/api/public/invites/${inviteToken}/join`, { headers: h })));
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
    expect((await request.post(`/api/public/invites/${token}/join`, { headers: outsider })).status()).toBe(404);
    await page.goto(link);
    await expect(page.locator('.error')).toContainText('no longer active');
  });
});

test.describe('Public stories', () => {
  test('can be read without an account and leave out usernames', async ({ page, browser, request, twoUsers, db }) => {
    const { user1, user2 } = twoUsers;
    const story = await createFinishedStory(db, user1, user2);
    await loginUserViaAPI(page, user1);
    await page.goto(`/story/${story.id}`);
    await page.click('button:has-text("Make Public")');
    const link = await page.getByLabel('Public story link').inputValue();

    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    await visitor.goto(link);
    await expect(visitor.locator('.story-text')).toHaveText('Once upon');
    await expect(visitor.locator('.public-story-credit')).toContainText('2 people');
    const body = await (await request.get(`/api/public/stories/${link.split('/').pop()}`)).text();
    for (const secret of [user1.username, user2.username, user1.email, user1.id, story.id]) {
      expect(body).not.toContain(secret);
    }
    await visitor.click('text=Start Your Own Story');
    await expect(visitor).toHaveURL(/\/register/);

    page.once('dialog', (dialog) => dialog.accept());
    await page.click('text=Make private again');
    await expect(page.locator('button:has-text("Make Public")')).toBeVisible();
    await visitor.goto(link);
    await expect(visitor.locator('text=This story is not available')).toBeVisible();
    await visitorContext.close();
  });

  test('can only be published by the creator, once finished', async ({ page, request, twoUsers, db }) => {
    const { user1, user2 } = twoUsers;
    const finished = await createFinishedStory(db, user1, user2);
    expect((await request.post(`/api/stories/${finished.id}/publish`, { headers: await tokenFor(request, user2) })).status()).toBe(403);
    const unfinished = await createTestStory(user1.id);
    await addWord(unfinished.id, user1.id, 'Once', 0);
    expect((await request.post(`/api/stories/${unfinished.id}/publish`, { headers: await tokenFor(request, user1) })).status()).toBe(400);

    await loginUserViaAPI(page, user2);
    await page.goto(`/story/${finished.id}`);
    await expect(page.locator('.story-ended-message')).toBeVisible();
    await expect(page.locator('button:has-text("Make Public")')).toHaveCount(0);
  });
});

test.describe('Link previews', () => {
  test('describe the story or invitation, with special characters made safe', async ({ request, twoUsers, db }) => {
    const { user1, user2 } = twoUsers;
    const headers = await tokenFor(request, user1);
    const title = '<script>alert("x")</script> & $& $1';
    const story = await createFinishedStory(db, user1, user2, title);
    const { publicToken } = await (await request.post(`/api/stories/${story.id}/publish`, { headers })).json();
    const response = await request.get(`${API}/s/${publicToken}`);
    const html = await response.text();
    expect(html).toContain('<meta property="og:title" content="&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; $&amp; $1" />');
    expect(html).toContain('<meta property="og:description" content="Once upon" />');
    expect(html).toContain('/og-image.jpg');
    expect(html).not.toContain('alert("x")');
    expect(html).toContain('id="root"');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(response.headers()['content-security-policy']).toBeUndefined();

    const open = await createTestStory(user1.id, 'Open Story');
    const { inviteToken } = await (await request.post(`/api/stories/${open.id}/invite-link`, { headers })).json();
    const invite = await (await request.get(`${API}/join/${inviteToken}`)).text();
    expect(invite).toContain(`${user1.username} invited you to write a story`);
    expect(invite).toContain('Open Story');
  });

  test('fall back to the general one for unknown links', async ({ request }) => {
    const response = await request.get(`${API}/s/unknown`);
    expect(response.status()).toBe(200);
    const html = await response.text();
    expect(html).toContain('<meta property="og:title" content="One Word Story" />');
    expect(html).toContain('id="root"');
  });
});
