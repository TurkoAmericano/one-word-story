import pool from '../config/database.js';

// Both lookups return only what anyone holding the link may see

export const findInvite = async (token) => {
  const result = await pool.query(
    `SELECT s.title, s.is_ended, u.username AS creator_username,
            (SELECT COUNT(*)::int FROM story_participants WHERE story_id = s.id) AS participant_count
     FROM stories s
     LEFT JOIN users u ON s.created_by = u.id
     WHERE s.invite_token = $1`,
    [token]
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    title: row.title,
    isEnded: row.is_ended,
    creatorUsername: row.creator_username,
    participantCount: row.participant_count,
  };
};

// Leaves out usernames, because only the creator agreed to publish the story
export const findPublicStory = async (token) => {
  const result = await pool.query(
    `SELECT s.title, s.ended_at,
            (SELECT STRING_AGG(word, ' ' ORDER BY word_position)
             FROM story_words WHERE story_id = s.id) AS text,
            (SELECT COUNT(*)::int FROM story_participants WHERE story_id = s.id) AS participant_count
     FROM stories s
     WHERE s.public_token = $1 AND s.is_ended`,
    [token]
  );

  if (result.rows.length === 0) return null;

  const row = result.rows[0];
  return {
    title: row.title,
    text: row.text,
    endedAt: row.ended_at,
    participantCount: row.participant_count,
  };
};
