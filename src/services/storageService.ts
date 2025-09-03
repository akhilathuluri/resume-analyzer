import { supabase } from '../lib/supabase'
import type { User } from '@supabase/supabase-js'

export interface StorageStats {
  total_storage_used?: number
  total_size?: number
  total_files: number
  updated_at: string
}

export interface ResumeFile {
  id: string
  filename: string
  file_size: number
  created_at: string
  updated_at?: string
  content_length?: number
  folder_id?: string
  file_path: string
}

export interface FolderInfo {
  id: string
  name: string
  created_at: string
  file_count: number
  total_size: number
}

export interface StorageBreakdown {
  by_folder: FolderInfo[]
  by_file_type: { extension: string; count: number; total_size: number }[]
  by_date: { date: string; count: number; total_size: number }[]
  largest_files: ResumeFile[]
  recent_files: ResumeFile[]
}

class StorageServiceImpl {
  async getStorageStats(user: User): Promise<StorageStats | null> {
    try {
      const { data: stats, error } = await supabase
        .from('user_storage')
        .select('*')
        .eq('user_id', user.id)
        .single()

      if (error && error.code !== 'PGRST116') {
        throw error
      }

      return stats
    } catch (error) {
      console.error('Error fetching storage stats:', error)
      return null
    }
  }

  async recalculateStorageStats(user: User): Promise<StorageStats> {
    try {
      // Get ALL files without any limit to ensure accurate count
      const { data: resumes, error: resumesError } = await supabase
        .from('resumes')
        .select('file_size')
        .eq('user_id', user.id)
        .limit(5000) // Explicit high limit to bypass Supabase's default 1000 limit

      if (resumesError) throw resumesError

      const totalSize = resumes?.reduce((sum, resume) => sum + resume.file_size, 0) || 0
      const totalFiles = resumes?.length || 0

      console.log(`[StorageService] Recalculated stats: ${totalFiles} files, ${this.formatFileSize(totalSize)}`)

      const newStats: StorageStats = {
        total_storage_used: totalSize,
        total_files: totalFiles,
        updated_at: new Date().toISOString(),
      }

      // Update storage stats in database
      const { error: upsertError } = await supabase
        .from('user_storage')
        .upsert(
          {
            user_id: user.id,
            ...newStats,
          },
          { onConflict: 'user_id' }
        )

      if (upsertError) throw upsertError

      return newStats
    } catch (error) {
      console.error('Error recalculating storage stats:', error)
      throw error
    }
  }

  async getAllFiles(user: User, limit?: number): Promise<ResumeFile[]> {
    try {
      let query = supabase
        .from('resumes')
        .select('id, filename, file_size, created_at, updated_at, folder_id, file_path, content')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      // Apply limit - if not specified, set a high limit to bypass Supabase's default 1000 limit
      if (limit && limit > 0) {
        query = query.limit(limit)
      } else {
        // Set a high limit to get all files (Supabase defaults to 1000 if no limit specified)
        query = query.limit(5000)
      }

      const { data: resumes, error } = await query

      if (error) throw error

      console.log(`[StorageService] Retrieved ${resumes?.length || 0} files${limit ? ` (limited to ${limit})` : ' (no limit)'}`)

      return resumes?.map(resume => ({
        ...resume,
        content_length: resume.content?.length || 0
      })) || []
    } catch (error) {
      console.error('Error fetching all files:', error)
      return []
    }
  }

  async getStorageBreakdown(user: User): Promise<StorageBreakdown> {
    try {
      // Get ALL files for accurate breakdown - no limit
      const files = await this.getAllFiles(user)

      console.log(`[StorageService] Calculating breakdown for ${files.length} files`)

      // Group by folder
      const folderMap = new Map<string, { name: string; files: ResumeFile[] }>()
      
      // Get folder information
      const { data: folders, error: foldersError } = await supabase
        .from('folders')
        .select('id, name')
        .eq('user_id', user.id)

      if (foldersError) throw foldersError

      const folderLookup = new Map(folders?.map(f => [f.id, f.name]) || [])

      for (const file of files) {
        const folderId = file.folder_id || 'root'
        const folderName = file.folder_id ? (folderLookup.get(file.folder_id) || 'Unknown Folder') : 'Root'
        
        if (!folderMap.has(folderId)) {
          folderMap.set(folderId, { name: folderName, files: [] })
        }
        folderMap.get(folderId)!.files.push(file)
      }

      const by_folder: FolderInfo[] = Array.from(folderMap.entries()).map(([id, { name, files }]) => ({
        id,
        name,
        created_at: files[0]?.created_at || new Date().toISOString(),
        file_count: files.length,
        total_size: files.reduce((sum, f) => sum + f.file_size, 0)
      }))

      // Group by file type
      const fileTypeMap = new Map<string, { count: number; total_size: number }>()
      for (const file of files) {
        const extension = file.filename.split('.').pop()?.toLowerCase() || 'unknown'
        if (!fileTypeMap.has(extension)) {
          fileTypeMap.set(extension, { count: 0, total_size: 0 })
        }
        const typeInfo = fileTypeMap.get(extension)!
        typeInfo.count++
        typeInfo.total_size += file.file_size
      }

      const by_file_type = Array.from(fileTypeMap.entries()).map(([extension, info]) => ({
        extension,
        ...info
      }))

      // Group by upload date (last 30 days)
      const dateMap = new Map<string, { count: number; total_size: number }>()
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)

      for (const file of files) {
        const fileDate = new Date(file.created_at)
        if (fileDate >= thirtyDaysAgo) {
          const dateStr = fileDate.toISOString().split('T')[0]
          if (!dateMap.has(dateStr)) {
            dateMap.set(dateStr, { count: 0, total_size: 0 })
          }
          const dateInfo = dateMap.get(dateStr)!
          dateInfo.count++
          dateInfo.total_size += file.file_size
        }
      }

      const by_date = Array.from(dateMap.entries())
        .map(([date, info]) => ({ date, ...info }))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

      // Get largest files (top 10)
      const largest_files = [...files]
        .sort((a, b) => b.file_size - a.file_size)
        .slice(0, 10)

      // Get recent files (last 20)
      const recent_files = files.slice(0, 20)

      return {
        by_folder,
        by_file_type,
        by_date,
        largest_files,
        recent_files
      }
    } catch (error) {
      console.error('Error getting storage breakdown:', error)
      return {
        by_folder: [],
        by_file_type: [],
        by_date: [],
        largest_files: [],
        recent_files: []
      }
    }
  }

  async deleteFile(user: User, fileId: string): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('resumes')
        .delete()
        .eq('user_id', user.id)
        .eq('id', fileId)

      if (error) throw error

      // Recalculate storage stats after deletion
      await this.recalculateStorageStats(user)
      
      return true
    } catch (error) {
      console.error('Error deleting file:', error)
      return false
    }
  }

  formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  getStoragePercentage(usedBytes: number, maxBytes: number = 500 * 1024 * 1024): number {
    return Math.min((usedBytes / maxBytes) * 100, 100)
  }

  async debugStorageCount(user: User): Promise<void> {
    try {
      console.log('[StorageService] === COMPREHENSIVE DEBUG STORAGE COUNT ===')
      
      // Get exact count from resumes table using proper count syntax
      const { count: exactCount, error: countError } = await supabase
        .from('resumes')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)

      console.log(`[StorageService] 📊 Resumes table count (exact): ${exactCount}`)

      // Get actual records to analyze details
      const { data: resumes, error: dataError } = await supabase
        .from('resumes')
        .select('id, filename, file_size, created_at, file_path')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(2000) // Get more records to see the full picture

      if (dataError) throw dataError

      console.log(`[StorageService] 📋 Resumes data retrieved: ${resumes?.length || 0} records`)
      
      // Check for potential issues
      if (resumes) {
        const duplicateFilenames = resumes.reduce((acc, resume) => {
          acc[resume.filename] = (acc[resume.filename] || 0) + 1
          return acc
        }, {} as Record<string, number>)
        
        const duplicates = Object.entries(duplicateFilenames).filter(([_, count]) => count > 1)
        if (duplicates.length > 0) {
          console.log(`[StorageService] ⚠️ Found ${duplicates.length} duplicate filenames:`, duplicates.slice(0, 5))
        }

        // Show size distribution
        const totalSize = resumes.reduce((sum, r) => sum + (r.file_size || 0), 0)
        console.log(`[StorageService] 📏 Total size in resumes table: ${this.formatFileSize(totalSize)}`)
      }
      
      // Get user storage stats from cache
      const stats = await this.getStorageStats(user)
      console.log('[StorageService] 💾 Cached stats:', {
        total_files: stats?.total_files,
        total_size: this.formatFileSize(stats?.total_storage_used || 0),
        updated_at: stats?.updated_at
      })

      // Try to get storage bucket objects (may fail due to RLS)
      try {
        const { data: storageList, error: storageError } = await supabase.storage
          .from('resumes')
          .list(user.id, {
            limit: 2000,
            sortBy: { column: 'created_at', order: 'desc' }
          })

        if (!storageError && storageList) {
          console.log(`[StorageService] 📁 Storage bucket objects: ${storageList.length}`)
          
          const storageSize = storageList.reduce((sum, file) => {
            return sum + (file.metadata?.size || 0)
          }, 0)
          console.log(`[StorageService] 📏 Total size in storage bucket: ${this.formatFileSize(storageSize)}`)

          // Check for filename mismatches
          if (resumes && storageList.length > 0) {
            const resumeFilenames = new Set(resumes.map(r => r.filename))
            const storageFilenames = new Set(storageList.map(s => s.name))
            
            const onlyInDB = resumes.filter(r => !storageFilenames.has(r.filename)).length
            const onlyInStorage = storageList.filter(s => !resumeFilenames.has(s.name)).length
            
            console.log(`[StorageService] 🔍 Mismatch analysis:`)
            console.log(`  - Files in DB only: ${onlyInDB}`)
            console.log(`  - Files in storage only: ${onlyInStorage}`)
          }
        } else if (storageError) {
          console.log(`[StorageService] ⚠️ Storage access error (expected):`, storageError.message)
        }
      } catch (storageErr) {
        console.log('[StorageService] ⚠️ Could not access storage bucket (RLS restrictions)')
      }

      // Test our service methods
      const serviceFiles = await this.getAllFiles(user)
      console.log(`[StorageService] 🔧 Our getAllFiles() method returned: ${serviceFiles.length} files`)

      // Summary comparison
      console.log('[StorageService] 📈 FINAL SUMMARY:')
      console.log(`  🎯 Expected (your dashboard): ~1044 files`)
      console.log(`  📊 Database exact count: ${exactCount}`)
      console.log(`  📋 Database query result: ${resumes?.length || 0}`)
      console.log(`  💾 Cached stats: ${stats?.total_files || 'N/A'}`)
      console.log(`  🔧 Service method: ${serviceFiles.length}`)
      
      if (countError) console.error('[StorageService] ❌ Count error:', countError)
      
      console.log('[StorageService] === END COMPREHENSIVE DEBUG ===')
    } catch (error) {
      console.error('[StorageService] ❌ Debug error:', error)
    }
  }
}

export const storageService = new StorageServiceImpl()
