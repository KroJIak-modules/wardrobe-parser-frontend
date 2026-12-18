import { useLayoutEffect, useRef, useState } from "react";

type ImageStatus = "loading" | "loaded" | "error";

type Props = {
  src: string;
  alt: string;
  className?: string;
  loading?: "lazy" | "eager";
  skeletonClassName?: string;
};

/**
 * Картинка с собственным скелетоном: текст и остальные данные страницы
 * показываются сразу, а на месте конкретного изображения пульсирует
 * заглушка, пока оно не загрузится.
 */
export function AdminImageWithSkeleton({
  src,
  alt,
  className = "",
  loading = "lazy",
  skeletonClassName = "admin-settings-skeleton-media",
}: Props) {
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [imageState, setImageState] = useState<{ src: string; status: ImageStatus }>({
    src,
    status: "loading",
  });
  const status = imageState.src === src ? imageState.status : "loading";

  useLayoutEffect(() => {
    const image = imageRef.current;
    if (image?.complete && image.naturalWidth > 0) {
      setImageState({ src, status: "loaded" });
    }
  }, [src]);

  return (
    <>
      {status === "loading" ? (
        <div className={`skeleton ${skeletonClassName}`} aria-hidden="true" />
      ) : null}
      {status !== "error" ? (
        <img
          ref={imageRef}
          key={src}
          src={src}
          alt={alt}
          className={className}
          loading={loading}
          decoding="async"
          style={
            status === "loaded"
              ? undefined
              : {
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  pointerEvents: "none",
                }
          }
          onLoad={() => setImageState({ src, status: "loaded" })}
          onError={() => setImageState({ src, status: "error" })}
        />
      ) : null}
    </>
  );
}
