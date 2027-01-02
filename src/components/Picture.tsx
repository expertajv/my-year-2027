import { ImageOff } from 'lucide-react';
import { usePictureUrl } from '../lib/images';
import { libraryPhoto } from '../data/library';

/** One board picture, from the person's own or the built-in set. Fills its box. */
export function Picture({ picture, alt, className = '', quiet }: { picture: string; alt?: string; className?: string; quiet?: boolean }) {
  const [kind, name = ''] = picture.split(':');
  const own = usePictureUrl(kind === 'mine' ? name : null);
  const built = kind === 'library' ? libraryPhoto(name) : undefined;
  const url = built?.url ?? own;
  if (url) return <img src={url} alt={alt ?? built?.alt ?? ''} loading="lazy" draggable={false} className={`animate-sky size-full object-cover ${className}`} />;
  if (quiet) return null;
  if (kind === 'mine' && own === undefined) return <span className="block size-full animate-pulse bg-raised" />;
  return <span className="grid size-full place-content-center justify-items-center gap-2 bg-raised p-3 text-center text-sm text-soft"><ImageOff size={22} aria-hidden />{kind === 'mine' ? 'This picture hasn’t reached this device yet' : 'Picture not available'}</span>;
}
