import { test, expect } from './fixtures.js';
import { loginUserViaAPI } from './utils/auth.js';
import { createTestStory, createTestUser } from './utils/database.js';

const addParticipant = (db, storyId, userId, turnOrder) => db.query(
  'INSERT INTO story_participants (story_id, user_id, turn_order) VALUES ($1, $2, $3)',
  [storyId, userId, turnOrder]
);

const setVerificationToken = (db, email, token) => db.query(
  'UPDATE users SET verification_token = $1 WHERE email = $2',
  [token, email]
);

test.describe('Admin access', () => {
  test('needs a verified email address', async ({ page, request }) => {
    const email = process.env.ADMIN_EMAIL || 'admin@test.com';
    await createTestUser({ email, username: 'impostor', emailVerified: false });

    const login = await request.post('/api/auth/login', { data: { email, password: 'password123' } });
    const { token } = await login.json();
    const users = await request.get('/api/admin/users', { headers: { Authorization: `Bearer ${token}` } });
    expect(users.status()).toBe(403);

    await loginUserViaAPI(page, { email, password: 'password123' });
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('.nav-admin')).toHaveCount(0);
  });
});

test.describe('Email verification link', () => {
  test('is submitted once, shows no error and signs in a new browser', async ({ page, unverifiedUser, db }) => {
    await setVerificationToken(db, unverifiedUser.email, 'verify-once');
    let requests = 0;
    page.on('request', (request) => {
      if (request.url().includes('/auth/verify/')) requests += 1;
    });

    await page.goto('/verify-email?token=verify-once');
    await expect(page.locator('.success')).toContainText('Email verified successfully');
    await page.waitForTimeout(1000);
    await expect(page.locator('.error')).toHaveCount(0);

    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('.nav-username')).toHaveText(unverifiedUser.username);
    await expect(page.locator('.verification-notice')).toHaveCount(0);
    expect(requests).toBe(1);
  });

  test('is picked up by a browser that was already signed in', async ({ page, unverifiedUser, db }) => {
    await loginUserViaAPI(page, unverifiedUser);
    await page.goto('/create');
    await expect(page.locator('.verification-notice')).toBeVisible();

    await db.query('UPDATE users SET email_verified = TRUE WHERE email = $1', [unverifiedUser.email]);
    await page.reload();
    await expect(page.locator('.verification-notice')).toHaveCount(0);
  });
});

test.describe('Failed login', () => {
  test('shows the error and keeps the form filled in', async ({ page, verifiedUser }) => {
    await page.goto('/login');
    await page.fill('#email', verifiedUser.email);
    await page.fill('#password', 'wrongpassword');
    await page.click('button[type="submit"]');

    await expect(page.locator('.error')).toHaveText('Invalid credentials');
    await page.waitForTimeout(1000);
    await expect(page.locator('.error')).toBeVisible();
    await expect(page.locator('#email')).toHaveValue(verifiedUser.email);
  });

  test('an invalid session still goes to the login page', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      localStorage.setItem('token', 'not-a-valid-token');
      localStorage.setItem('user', JSON.stringify({ username: 'old', emailVerified: true }));
    });
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
    expect(await page.evaluate(() => localStorage.getItem('token'))).toBeNull();
  });
});

test.describe('Live updates', () => {
  test('show the other player\'s word, turn and ending without a reload', async ({ page, browser, twoUsers, db }) => {
    test.setTimeout(60000);
    const { user1, user2 } = twoUsers;
    const story = await createTestStory(user1.id, 'Live Story');
    await addParticipant(db, story.id, user2.id, 1);

    const otherContext = await browser.newContext();
    const otherPage = await otherContext.newPage();
    await loginUserViaAPI(page, user1);
    await loginUserViaAPI(otherPage, user2);
    await page.goto(`/story/${story.id}`);
    await otherPage.goto(`/story/${story.id}`);
    await expect(otherPage.locator('.waiting-message')).toBeVisible();

    await page.fill('.word-input', 'Hello');
    await page.click('button:has-text("Add Word")');
    await expect(otherPage.locator('.story-text')).toHaveText('Hello', { timeout: 15000 });
    await expect(otherPage.locator('.your-turn-banner')).toBeVisible();

    // A refresh must not clear a half-typed word
    await otherPage.fill('.word-input', 'hal');
    await otherPage.waitForTimeout(11000);
    await expect(otherPage.locator('.word-input')).toHaveValue('hal');

    otherPage.once('dialog', (dialog) => dialog.accept());
    await otherPage.click('button:has-text("End Story")');
    await expect(page.locator('.story-ended-message')).toBeVisible({ timeout: 15000 });
    await otherContext.close();
  });

  test('show a new participant without a reload', async ({ page, twoUsers, db }) => {
    const { user1, user2 } = twoUsers;
    const story = await createTestStory(user1.id, 'Joining Story');
    await loginUserViaAPI(page, user1);
    await page.goto(`/story/${story.id}`);
    await expect(page.locator('.participant-name')).toHaveCount(1);

    await addParticipant(db, story.id, user2.id, 1);
    await expect(page.locator('.participant-name')).toHaveCount(2, { timeout: 15000 });
  });
});

test.describe('Delete button', () => {
  test('is only shown to the story\'s creator', async ({ page, twoUsers, db }) => {
    const { user1, user2 } = twoUsers;
    const story = await createTestStory(user1.id, 'Creator Only');
    await addParticipant(db, story.id, user2.id, 1);

    await loginUserViaAPI(page, user2);
    await page.goto(`/story/${story.id}`);
    await expect(page.locator('h2:has-text("Creator Only")')).toBeVisible();
    await expect(page.locator('button:has-text("Delete Story")')).toHaveCount(0);

    await loginUserViaAPI(page, user1);
    await page.goto(`/story/${story.id}`);
    await expect(page.locator('button:has-text("Delete Story")')).toBeVisible();
  });
});
