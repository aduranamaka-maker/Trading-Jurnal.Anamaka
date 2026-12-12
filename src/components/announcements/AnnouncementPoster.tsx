import React, { useEffect, useState } from 'react';
import { downloadAnnouncementPosterBlobUrl } from '../../services/announcementService';

interface AnnouncementPosterProps {
  posterPath?: string | null;
  alt: string;
  className?: string;
  onVisibilityChange?: (visible: boolean) => void;
}

/**
 * Loads an announcement poster securely from the private `announcement-posters` bucket
 * using Blob Object URLs and revokes them automatically on change or unmount.
 * Renders nothing if no poster exists or if loading/decoding fails.
 */
export const AnnouncementPoster: React.FC<AnnouncementPosterProps> = ({
  posterPath,
  alt,
  className = '',
  onVisibilityChange,
}) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;

    setObjectUrl(null);
    setHasError(false);
    onVisibilityChange?.(false);

    if (!posterPath) {
      return;
    }

    downloadAnnouncementPosterBlobUrl(posterPath).then((url) => {
      if (!active) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      if (url) {
        createdUrl = url;
        setObjectUrl(url);
        onVisibilityChange?.(true);
      } else {
        setHasError(true);
        onVisibilityChange?.(false);
      }
    });

    return () => {
      active = false;
      onVisibilityChange?.(false);
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [posterPath, onVisibilityChange]);

  if (!posterPath || hasError || !objectUrl) {
    return null;
  }

  return (
    <img
      src={objectUrl}
      alt={alt}
      loading="lazy"
      onError={() => {
        setHasError(true);
        onVisibilityChange?.(false);
        if (objectUrl) {
          URL.revokeObjectURL(objectUrl);
        }
        setObjectUrl(null);
      }}
      className={className}
    />
  );
};
