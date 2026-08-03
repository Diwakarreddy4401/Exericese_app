import { ImageIcon } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import { cn } from "@/lib/utils";

interface BlobImageProps {
  blob?: Blob;
  alt: string;
  className?: string;
}

export function BlobImage({ blob, alt, className }: BlobImageProps) {
  const url = useObjectUrl(blob);

  if (!url) {
    return (
      <div className={cn("flex items-center justify-center rounded-md bg-muted text-muted-foreground", className)}>
        <ImageIcon className="h-5 w-5" />
      </div>
    );
  }

  return <img src={url} alt={alt} className={cn("rounded-md object-cover", className)} />;
}
