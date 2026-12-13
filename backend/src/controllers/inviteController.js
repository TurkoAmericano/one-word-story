import pool from '../config/database.js';
import { AppError } from '../middleware/errorHandler.js';
import { generateLinkToken } from '../utils/tokenUtils.js';

// Keeps turns moving if an invite link spreads further than intended
const MAX_PARTICIPANTS = 20;

// Creates the story's invite link, or returns the existing one
export const createInviteLink = async (req, res, next) => {
  try {
    const { id } = req.params;

    const storyResult = await pool.query(
      `SELECT s.is_ended
       FROM stories s
       INNER JOIN story_participants sp ON s.id = sp.story_id AND sp.user_id = $2
       WHERE s.id = $1`,
      [id, req.user.id]
    );

    if (storyResult.rows.length === 0) {
      throw new AppError('Story not found or you are not a participant', 403);
    }

    if (storyResult.rows[0].is_ended) {
      throw new AppError('Cannot invite to an ended story', 400);
    }

    const result = await pool.query(
      `UPDATE stories SET invite_token = COALESCE(invite_token, $2)
       WHERE id = $1
       RETURNING invite_token`,
      [id, generateLinkToken()]
    );

    res.json({ inviteToken: result.rows[0].invite_token });
  } catch (error) {
    next(error);
  }
};

export const disableInviteLink = async (req, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE stories SET invite_token = NULL
       WHERE id = $1 AND created_by = $2
       RETURNING id`,
      [req.params.id, req.user.id]
    );

    if (result.rows.length === 0) {
      throw new AppError('Story not found or you are not the creator', 403);
    }

    res.json({ message: 'Invite link turned off' });
  } catch (error) {
    next(error);
  }
};

export const getInvite = async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT s.is_ended, u.username AS creator_username
       FROM stories s
       LEFT JOIN users u ON s.created_by = u.id
       WHERE s.invite_token = $1`,
      [req.params.token]
    );

    if (result.rows.length === 0) {
      throw new AppError('This invite link is no longer active', 404);
    }

    // Leaves out the title, so the page can't show a stranger's message
    const invite = result.rows[0];
    res.json({
      invite: {
        creatorUsername: invite.creator_username,
        isEnded: invite.is_ended,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const joinStory = async (req, res, next) => {
  const client = await pool.connect();

  try {
    const userId = req.user.id;

    await client.query('BEGIN');

    // The lock stops two people who join together from getting the same turn
    const storyResult = await client.query(
      'SELECT id, is_ended FROM stories WHERE invite_token = $1 FOR UPDATE',
      [req.params.token]
    );

    if (storyResult.rows.length === 0) {
      throw new AppError('This invite link is no longer active', 404);
    }

    const story = storyResult.rows[0];

    const participantsResult = await client.query(
      `SELECT COUNT(*)::int AS count,
              COALESCE(MAX(turn_order), -1) + 1 AS next_turn,
              COALESCE(BOOL_OR(user_id = $2), FALSE) AS already_joined
       FROM story_participants
       WHERE story_id = $1`,
      [story.id, userId]
    );
    const { count, next_turn: nextTurn, already_joined: alreadyJoined } = participantsResult.rows[0];

    if (!alreadyJoined) {
      if (story.is_ended) {
        throw new AppError('This story has ended', 400);
      }

      if (count >= MAX_PARTICIPANTS) {
        throw new AppError('This story is full', 400);
      }

      await client.query(
        `INSERT INTO story_participants (story_id, user_id, turn_order)
         VALUES ($1, $2, $3)`,
        [story.id, userId, nextTurn]
      );
    }

    await client.query('COMMIT');

    res.json({ storyId: story.id });
  } catch (error) {
    await client.query('ROLLBACK');
    next(error);
  } finally {
    client.release();
  }
};
