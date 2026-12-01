import { getSupabaseClient } from '../supabase/config'

export type ImageUploadProgress = {
  fileName: string
  progress: number
  status: 'queued' | 'uploading' | 'done' | 'error'
}

const bucketName = 'property-images'
const maximumImageSize = 5 * 1024 * 1024
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])

export function isStorageConfigured(): boolean {
  return Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
}

export async function uploadPropertyImages(
  files: File[],
  ownerId: string,
  onProgress?: (items: ImageUploadProgress[]) => void,
): Promise<string[]> {
  const client = await getSupabaseClient()
  const { data: { user }, error: authError } = await client.auth.getUser()
  if (authError) throw authError
  if (!user || user.id !== ownerId) throw new Error('You must be signed in as this owner to upload property images.')
  for (const file of files) {
    if (!allowedTypes.has(file.type)) throw new Error('Upload JPEG, PNG, or WebP images only.')
    if (file.size > maximumImageSize) throw new Error('Each image must be 5 MB or smaller.')
  }

  const progressItems: ImageUploadProgress[] = files.map((file) => ({
    fileName: file.name,
    progress: 0,
    status: 'queued',
  }))
  onProgress?.(progressItems)

  const urls: string[] = []
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index]
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '-')
    const objectPath = `${ownerId}/${crypto.randomUUID()}-${safeName}`
    progressItems[index] = { ...progressItems[index], status: 'uploading' }
    onProgress?.([...progressItems])

    const { error } = await client.storage.from(bucketName).upload(objectPath, file, {
      contentType: file.type,
      upsert: false,
    })
    if (error) {
      progressItems[index] = { ...progressItems[index], status: 'error' }
      onProgress?.([...progressItems])
      throw error
    }

    const { data } = client.storage.from(bucketName).getPublicUrl(objectPath)
    urls.push(data.publicUrl)
    progressItems[index] = { ...progressItems[index], progress: 100, status: 'done' }
    onProgress?.([...progressItems])
  }

  return urls
}
