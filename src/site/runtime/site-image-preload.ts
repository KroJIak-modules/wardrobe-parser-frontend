/**
 * Загрузка картинки заранее.
 *
 * Адрес должен совпадать с тем, который потом попадёт в <img>: только
 * тогда браузер берёт картинку из кэша, а не грузит её второй раз.
 */
export function preloadImage(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Failed to preload image: ${src}`));
    image.src = src;
  });
}
