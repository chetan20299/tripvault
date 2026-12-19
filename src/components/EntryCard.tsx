import { Link } from 'react-router-dom';
import { MapPin, Phone, Mail, Flag, Images } from 'lucide-react';
import type { Category, Entry, ImageMeta } from '../types';
import { CategoryIcon, RecordSync } from './common';
import { ImageThumb } from './images';
import { Stars } from './ui';
import { cn } from '../lib/util';

const PRIORITY = { high: 'text-red-600 bg-red-500/10', medium: 'text-accent-600 bg-accent-500/10', low: 'text-slate-500 bg-slate-500/10' };

export function EntryCard({ entry, category, images }: { entry: Entry; category?: Category; images: ImageMeta[] }) {
  const photos = entry.imageIds.filter((id) => images.some((i) => i.id === id && !i.deletedAt));
  const thumb = images.find((i) => i.id === photos[0]);
  return (
    <Link to={`/entry/${entry.id}`} className="card flex gap-3 p-3.5 transition hover:-translate-y-0.5 hover:shadow-lg sm:p-4">
      {/* On phones the photo already identifies the entry; the icon would only squeeze the title. */}
      <span className={cn(thumb && 'hidden sm:block')}><CategoryIcon category={category} /></span>
      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 break-words text-[15px] font-bold leading-snug sm:text-base">{entry.title}</h3>
        {entry.contactName && <div className="truncate text-sm text-muted">{entry.contactName}</div>}
        {entry.description && <p className="mt-1 line-clamp-2 break-words text-sm text-ink/75">{entry.description}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {entry.priority && <span className={cn('chip !py-0.5 capitalize', PRIORITY[entry.priority])}><Flag className="h-3 w-3" />{entry.priority}</span>}
          {entry.rating > 0 && <Stars value={entry.rating} size="h-3.5 w-3.5" />}
          {entry.address && <span className="flex min-w-0 items-center gap-1"><MapPin className="h-3.5 w-3.5 shrink-0" /><span className="truncate max-w-[14rem]">{entry.address}</span></span>}
          {entry.phone && <span className="flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{entry.phone}</span>}
          {entry.email && <span className="hidden items-center gap-1 sm:flex"><Mail className="h-3.5 w-3.5" />{entry.email}</span>}
          <RecordSync status={entry.syncStatus} />
        </div>
        {entry.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{entry.tags.map((t) => <span key={t} className="chip !py-0.5">#{t}</span>)}</div>}
      </div>
      {thumb && (
        <div className="pointer-events-none relative h-16 w-16 shrink-0 sm:h-20 sm:w-20">
          <ImageThumb image={thumb} className="h-full w-full rounded-xl" />
          {photos.length > 1 && <span className="absolute bottom-1 left-1 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-bold text-white"><Images className="h-3 w-3" />{photos.length}</span>}
        </div>
      )}
    </Link>
  );
}
