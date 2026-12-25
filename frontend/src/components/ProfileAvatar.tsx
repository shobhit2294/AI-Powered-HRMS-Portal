import { useEffect, useState } from 'react';
import { api } from '../services/api';

export function ProfileAvatar({ employeeId, hasPhoto, fallback, className = 'avatar' }: { employeeId: number; hasPhoto: boolean; fallback: string; className?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!hasPhoto) { setSrc(''); return; }
    let active = true;
    let objectUrl = '';
    api.employeePhoto(employeeId).then(blob => {
      objectUrl = URL.createObjectURL(blob);
      if (active) setSrc(objectUrl);
      else URL.revokeObjectURL(objectUrl);
    }).catch(() => setSrc(''));
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [employeeId, hasPhoto]);
  return <span className={className}>{src ? <img src={src} alt="" /> : fallback}</span>;
}
