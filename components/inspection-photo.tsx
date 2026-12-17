'use client';
import { MediaGallery } from './media-gallery';
export function InspectionPhoto({ id, hasPhoto, writable=false }: { id:string; hasPhoto:boolean; writable?:boolean }) {
  return <MediaGallery inspectionId={id} writable={writable} compact empty={hasPhoto}/>;
}
