import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { publicAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import '../styles/story-board.css';
import '../styles/share-link.css';

const PublicStory = () => {
  const { token } = useParams();
  const { isAuthenticated } = useAuth();
  const [story, setStory] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    publicAPI.getStory(token)
      .then((response) => setStory(response.data.story))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load story'));
  }, [token]);

  if (!story && !error) {
    return <div className="loading">Loading story...</div>;
  }

  return (
    <div className="public-story">
      <div className="container">
        {error ? (
          <div className="story-board"><p>{error}</p></div>
        ) : (
          <div className="story-board">
            <div className="story-header">
              <h2>{story.title || 'Untitled Story'}</h2>
            </div>
            <p className="story-text">{story.text}</p>
            <p className="public-story-credit">
              {story.participantCount > 1
                ? `Written by ${story.participantCount} people, one word at a time`
                : 'Written one word at a time'}
            </p>
          </div>
        )}

        <div className="public-story-invite">
          <h3>What would your friends write?</h3>
          <p>Take turns adding one word each and see where it goes.</p>
          <Link
            to={isAuthenticated ? '/create' : '/register'}
            state={isAuthenticated ? undefined : { from: '/create' }}
            className="btn btn-primary btn-lg"
          >
            Start Your Own Story
          </Link>
        </div>
      </div>
    </div>
  );
};

export default PublicStory;
