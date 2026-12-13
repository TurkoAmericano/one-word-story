import React, { useState } from 'react';
import { storyAPI } from '../services/api';
import ShareLink from './ShareLink';

const InviteLink = ({ storyId, isCreator }) => {
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const run = async (action, fallbackError) => {
    setError('');
    setLoading(true);
    try {
      await action();
    } catch (err) {
      setError(err.response?.data?.error || fallbackError);
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = () => run(async () => {
    const response = await storyAPI.createInviteLink(storyId);
    setToken(response.data.inviteToken);
  }, 'Failed to get the invite link');

  const handleTurnOff = () => {
    if (!window.confirm('Turn off this link? Nobody will be able to join with it any more.')) {
      return;
    }
    run(async () => {
      await storyAPI.disableInviteLink(storyId);
      setToken(null);
    }, 'Failed to turn off the link');
  };

  return (
    <div className="invite-link">
      <p className="share-hint">
        Send one link to a group chat. Anyone who opens it can join the story.
      </p>
      {token ? (
        <>
          <ShareLink
            url={`${window.location.origin}/join/${token}`}
            label="Invite link"
            shareText="Write a story with me, one word at a time!"
          />
          {isCreator && (
            <button type="button" onClick={handleTurnOff} className="share-off" disabled={loading}>
              Turn off this link
            </button>
          )}
        </>
      ) : (
        <button type="button" onClick={handleCreate} className="btn btn-primary btn-sm" disabled={loading}>
          {loading ? 'Getting link...' : 'Get Invite Link'}
        </button>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
};

export default InviteLink;
