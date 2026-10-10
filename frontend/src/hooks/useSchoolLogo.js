/**
 * NEMSEC EduOS — useSchoolProfile hook v1.9.5
 * Loads school profile once and caches it.
 * Copyright © NEMSEC. All Rights Reserved.
 */
import { useState, useEffect } from 'react';
import { getSchoolProfile } from '../db/database';

let cached = undefined;

export function useSchoolProfile() {
  const [profile, setProfile] = useState(cached || {});

  useEffect(() => {
    if (cached !== undefined) { setProfile(cached); return; }
    getSchoolProfile().then(data => {
      cached = data || {};
      setProfile(cached);
    }).catch(() => { cached = {}; setProfile({}); });
  }, []);

  function refresh() {
    cached = undefined;
    getSchoolProfile().then(data => { cached = data || {}; setProfile(cached); });
  }

  return { profile, refresh };
}

// Keep backward compat
export function useSchoolLogo() {
  const { profile } = useSchoolProfile();
  return { logo: profile?.schoolLogo || null };
}
