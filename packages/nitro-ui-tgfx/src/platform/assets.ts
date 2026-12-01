export function resolveAssetSource(
  source: number
): { uri?: string } | undefined {
  throw new Error(
    `[tgfx] numeric asset ids are not supported on NitroUI (got ${source}); pass a path or URL`
  )
}
