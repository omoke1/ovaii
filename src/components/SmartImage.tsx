import { useState } from 'react';
import { Shirt } from 'lucide-react';
import type { ImageCrop } from '../types';

interface SmartImageProps {
  crop: ImageCrop;
  alt: string;
  className?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
}

export function SmartImage({
  crop,
  alt,
  className = '',
  imgClassName = '',
  loading = 'lazy',
}: SmartImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-neutral-100 text-neutral-400 p-6 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <Shirt className="w-8 h-8 mb-2 stroke-[1.25]" aria-hidden="true" />
        <span className="text-xs font-medium text-neutral-500 line-clamp-2">{alt}</span>
      </div>
    );
  }

  const hasScale = typeof crop.scale === 'number' && crop.scale !== 1;
  const transformValue = hasScale ? `scale(${crop.scale})` : undefined;

  return (
    <div className={`relative overflow-hidden bg-[#f2f2f2] ${className}`}>
      <img
        src={crop.src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${imgClassName}`}
        style={{
          objectPosition: crop.objectPosition ?? '50% 20%',
          transform: transformValue,
          transformOrigin: crop.origin ?? '50% 50%',
          filter: crop.filter,
        }}
      />
    </div>
  );
}
