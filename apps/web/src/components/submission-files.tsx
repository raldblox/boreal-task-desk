// A result's files as the people on the task see them: photos inline, a PDF as a link, and a
// short video with its own player. Private files come from our own route, never a public URL.

const isVideo = (path: string) => /\.(webm|mp4)$/i.test(path);

export function SubmissionFiles({ paths, label = "The submitted photo" }: { paths: readonly string[]; label?: string }) {
  const photos = paths.filter((p) => !p.endsWith(".pdf") && !isVideo(p));
  return (
    <>
      {paths.map((path) => {
        const src = `/api/files/${path}`;
        if (path.endsWith(".pdf")) {
          return (
            <a key={path} href={src} className="text-primary underline underline-offset-4">
              Open the file
            </a>
          );
        }
        if (isVideo(path)) {
          return (
            <video key={path} src={src} controls playsInline preload="metadata" className="max-h-[28rem] w-full rounded-xl border bg-black">
              The short video from the place.
            </video>
          );
        }
        const photo = photos.indexOf(path) + 1;
        return (
          // eslint-disable-next-line @next/next/no-img-element -- private files are served by our own route
          <img key={path} src={src} alt={`${label} ${photo}`} className="max-h-[28rem] w-full rounded-xl border object-contain" />
        );
      })}
    </>
  );
}
