import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { storyAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import useAutoRefresh from '../hooks/useAutoRefresh';
import StoryBoard from '../components/StoryBoard';
import InviteLink from '../components/InviteLink';
import ShareStory from '../components/ShareStory';
import WordInput from '../components/WordInput';
import '../styles/story-view.css';

const StoryView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const latestRequest = useRef(0);
  const [story, setStory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showInvite, setShowInvite] = useState(false);

  useEffect(() => {
    loadStory();
  }, [id]);

  const loadStory = async ({ background = false } = {}) => {
    latestRequest.current += 1;
    const request = latestRequest.current;

    try {
      const response = await storyAPI.getStory(id);
      // A newer request has started, so this answer may be out of date
      if (request !== latestRequest.current) return;
      setStory(response.data.story);
      setError('');
    } catch (err) {
      if (request !== latestRequest.current) return;
      // Keep showing the story if only a background refresh failed
      if (background) {
        console.error('Failed to refresh story:', err);
      } else {
        setError(err.response?.data?.error || 'Failed to load story');
      }
    } finally {
      setLoading(false);
    }
  };

  useAutoRefresh(() => loadStory({ background: true }), !!story && !story.isEnded);

  const handleAddWord = async (word) => {
    await storyAPI.addWord(id, word);
    await loadStory(); // Reload to get updated story
  };

  const handleEndStory = async () => {
    await storyAPI.endStory(id);
    await loadStory(); // Reload to get updated story
  };

  const handleDelete = async () => {
    if (!window.confirm('Are you sure you want to delete this story? This cannot be undone.')) {
      return;
    }

    try {
      await storyAPI.deleteStory(id);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete story');
    }
  };

  if (loading) {
    return <div className="loading">Loading story...</div>;
  }

  if (error) {
    return (
      <div className="container" style={{ paddingTop: '40px' }}>
        <div className="error">{error}</div>
        <Link to="/dashboard" className="btn btn-primary" style={{ marginTop: '20px' }}>
          Back to Dashboard
        </Link>
      </div>
    );
  }

  if (!story) {
    return null;
  }

  const isCreator = story.createdBy.id === user?.id;

  return (
    <div className="story-view">
      <div className="container">
        <div className="story-actions">
          <Link to="/dashboard" className="btn btn-outline">
            ← Back to Dashboard
          </Link>
          <div className="action-buttons">
            {!story.isEnded && story.participantCount > 1 && (
              <button
                onClick={() => setShowInvite(!showInvite)}
                className="btn btn-secondary"
              >
                Invite Participants
              </button>
            )}
            {isCreator && (
              <button onClick={handleDelete} className="btn btn-danger">
                Delete Story
              </button>
            )}
          </div>
        </div>

        {!story.isEnded && (showInvite || story.participantCount < 2) && (
          <div className="invite-form-card">
            <h3>Invite Your Friends</h3>
            <InviteLink storyId={id} isCreator={isCreator} />
          </div>
        )}

        <StoryBoard story={story} />

        {story.isEnded && story.wordCount > 0 && (
          <ShareStory story={story} />
        )}

        <WordInput
          onAddWord={handleAddWord}
          onEndStory={handleEndStory}
          isYourTurn={story.isYourTurn}
          isEnded={story.isEnded}
          canEnd={story.wordCount > 0}
          participantCount={story.participantCount}
        />

        <div className="participants-card">
          <h3>Participants ({story.participants.length})</h3>
          <div className="participants-list">
            {story.participants.map((participant) => (
              <div key={participant.id} className="participant-item">
                <div className="participant-info">
                  <span className="participant-name">{participant.username}</span>
                  <span className="participant-turn">Turn {participant.turnOrder + 1}</span>
                </div>
                {story.currentTurn === participant.turnOrder && !story.isEnded && (
                  <span className="badge badge-warning">Current Turn</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default StoryView;
