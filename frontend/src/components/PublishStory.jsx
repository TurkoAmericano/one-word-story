import React, { useState } from 'react';
import { storyAPI } from '../services/api';
import ShareLink from './ShareLink';

const PublishStory = ({ story, isCreator, onChange }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isCreator && !story.publicToken) return null;

  const run = async (action, fallbackError) => {
    setError('');
    setLoading(true);
    try {
      await action(story.id);
      await onChange();
    } catch (err) {
      setError(err.response?.data?.error || fallbackError);
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = () => run(storyAPI.publishStory, 'Failed to make the story public');

  const handleUnpublish = () => {
    if (!window.confirm('Make this story private again? The link will stop working.')) {
      return;
    }
    run(storyAPI.unpublishStory, 'Failed to make the story private');
  };

  return (
    <div className="invite-form-card publish-card">
      <h3>Share This Story</h3>
      {story.publicToken ? (
        <>
          <p className="share-hint">Anyone with this link can read the story.</p>
          <ShareLink
            url={`${window.location.origin}/s/${story.publicToken}`}
            label="Public story link"
            shareText="We wrote this story one word at a time:"
          />
          {isCreator && (
            <button type="button" onClick={handleUnpublish} className="share-off" disabled={loading}>
              Make private again
            </button>
          )}
        </>
      ) : (
        <>
          <p className="share-hint">
            Make a page that anyone with the link can read. It shows the title and the story,
            but not who wrote it.
          </p>
          <button type="button" onClick={handlePublish} className="btn btn-primary btn-sm" disabled={loading}>
            {loading ? 'Making public...' : 'Make Public'}
          </button>
        </>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
};

export default PublishStory;
