import React, { useRef, useState } from 'react';
import '../styles/share-link.css';

const ShareLink = ({ url, label, shareText }) => {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copying isn't allowed here, so select the link for copying by hand
      inputRef.current.select();
    }
  };

  const handleShare = async () => {
    try {
      await navigator.share({ text: shareText, url });
    } catch (err) {
      // Closing the share menu also ends up here
      if (err.name !== 'AbortError') handleCopy();
    }
  };

  return (
    <div className="share-link">
      <input
        ref={inputRef}
        className="input"
        value={url}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        readOnly
      />
      <button type="button" onClick={handleCopy} className="btn btn-primary btn-sm">
        {copied ? 'Copied!' : 'Copy Link'}
      </button>
      {navigator.share && (
        <button type="button" onClick={handleShare} className="btn btn-outline btn-sm">
          Share
        </button>
      )}
    </div>
  );
};

export default ShareLink;
