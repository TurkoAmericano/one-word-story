import React, { useState } from 'react';
import { createStoryImage } from '../utils/storyImage';
import '../styles/share-link.css';

const ShareStory = ({ story }) => {
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const text = story.words.map((word) => word.word).join(' ');

  const handleDownload = async () => {
    setError('');
    setWorking(true);
    try {
      const blob = await createStoryImage({ title: story.title, text });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'one-word-story.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const handleCopy = async () => {
    setError('');
    try {
      await navigator.clipboard.writeText(story.title ? `${story.title}\n\n${text}` : text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copying is not allowed here. Select the story text above instead.');
    }
  };

  return (
    <div className="invite-form-card">
      <h3>Share This Story</h3>
      <p className="share-hint">
        Save it as a picture to post or send. Players' names are left out.
      </p>
      <div className="share-link">
        <button type="button" onClick={handleDownload} className="btn btn-primary btn-sm" disabled={working}>
          {working ? 'Making picture...' : 'Download Picture'}
        </button>
        <button type="button" onClick={handleCopy} className="btn btn-outline btn-sm">
          {copied ? 'Copied!' : 'Copy Text'}
        </button>
      </div>
      {error && <div className="error">{error}</div>}
    </div>
  );
};

export default ShareStory;
