import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { inviteAPI } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import '../styles/auth.css';
import '../styles/share-link.css';

const JoinStory = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [invite, setInvite] = useState(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    inviteAPI.getInvite(token)
      .then((response) => setInvite(response.data.invite))
      .catch((err) => setError(err.response?.data?.error || 'Failed to load invitation'));
  }, [token]);

  const handleJoin = async () => {
    setError('');
    setJoining(true);
    try {
      const response = await inviteAPI.joinStory(token);
      navigate(`/story/${response.data.storyId}`, { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join the story');
      setJoining(false);
    }
  };

  if (!invite && !error) {
    return <div className="loading">Loading invitation...</div>;
  }

  const canJoin = invite && !invite.isEnded;
  const returnHere = { from: `/join/${token}` };

  return (
    <div className="auth-page">
      <div className="container">
        <div className="auth-card">
          {invite ? (
            <>
              <h1 className="auth-title">Join the Story</h1>
              <p className="auth-subtitle">
                {invite.creatorUsername || 'A friend'} invited you to write a story together,
                one word at a time.
              </p>
            </>
          ) : (
            <h1 className="auth-title">Invitation</h1>
          )}

          {invite?.isEnded && (
            <p className="auth-subtitle">This story has already ended.</p>
          )}
          {error && <div className="error" style={{ textAlign: 'center' }}>{error}</div>}

          <div className="join-actions">
            {canJoin && isAuthenticated && (
              <button onClick={handleJoin} className="btn btn-primary" disabled={joining}>
                {joining ? 'Joining...' : 'Join the Story'}
              </button>
            )}
            {canJoin && !isAuthenticated && (
              <>
                <Link to="/register" state={returnHere} className="btn btn-primary">
                  Sign Up to Join
                </Link>
                <Link to="/login" state={returnHere} className="btn btn-outline">
                  I Have an Account
                </Link>
              </>
            )}
            {!canJoin && (
              <Link to="/" className="btn btn-primary">Go to One Word Story</Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default JoinStory;
