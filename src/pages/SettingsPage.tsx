import { useState, useEffect } from 'react'
import { Store as Storage, FileText, Calendar, RefreshCw, Settings as SettingsIcon, Database } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { AIDiagnostics } from '../components/AIDiagnostics'
import { FileListViewer } from '../components/FileListViewer'
import { StorageOverview } from '../components/StorageOverview'
import { storageService } from '../services/storageService'

interface StorageStats {
  total_storage_used?: number
  total_size?: number // Alternative field name
  total_files: number
  updated_at: string
}

type TabType = 'overview' | 'files' | 'analytics' | 'system'

export function SettingsPage() {
  const { user } = useAuth()
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<TabType>('overview')

  const tabs = [
    { id: 'overview' as const, label: 'Storage Overview', icon: Storage, color: 'blue' },
    { id: 'files' as const, label: 'File Manager', icon: FileText, color: 'green' },
    { id: 'analytics' as const, label: 'Analytics', icon: SettingsIcon, color: 'purple' },
    { id: 'system' as const, label: 'System Info', icon: Database, color: 'orange' },
  ]

  useEffect(() => {
    console.log('[SettingsPage] Component mounted, user:', user?.id || 'not logged in')
    fetchStorageStats()
  }, [user])

  const fetchStorageStats = async () => {
    if (!user) return

    setLoading(true)
    try {
      console.log('[SettingsPage] Fetching storage stats for user:', user.id)
      
      const stats = await storageService.getStorageStats(user)

      if (stats) {
        console.log('[SettingsPage] Using existing storage stats:', stats)
        setStorageStats(stats)
      } else {
        console.log('[SettingsPage] No existing stats found, calculating new ones...')
        await recalculateStorageStats()
      }
    } catch (error) {
      console.error('Error fetching storage stats:', error)
    } finally {
      setLoading(false)
    }
  }

  const recalculateStorageStats = async () => {
    if (!user) return

    try {
      console.log('[SettingsPage] Recalculating storage stats...')
      const newStats = await storageService.recalculateStorageStats(user)
      console.log('[SettingsPage] Storage stats updated successfully:', newStats)
      setStorageStats(newStats)
    } catch (error) {
      console.error('Error recalculating storage stats:', error)
    }
  }

  const forceRefreshStats = async () => {
    console.log('[SettingsPage] Force refresh triggered by user...')
    setLoading(true)
    await recalculateStorageStats()
    setLoading(false)
    console.log('[SettingsPage] Force refresh completed')
  }

  const handleFileDeleted = () => {
    // Refresh stats when a file is deleted
    fetchStorageStats()
  }

  const handleDataUpdate = () => {
    // Refresh stats when analytics data is updated
    fetchStorageStats()
  }

  const debugStorageCount = async () => {
    if (!user) return
    try {
      await storageService.debugStorageCount(user)
      alert('Debug information logged to console. Check the browser console for details.')
    } catch (error) {
      console.error('Debug error:', error)
      alert('Debug failed. Check console for error details.')
    }
  }

  const forceRecalculateWithCorrectCount = async () => {
    if (!user) return
    try {
      console.log('[SettingsPage] Force recalculating with correct count...')
      setLoading(true)
      
      // Force recalculate stats with the fixed high-limit queries
      const newStats = await storageService.recalculateStorageStats(user)
      console.log('[SettingsPage] Recalculated stats with correct count:', newStats)
      
      setStorageStats(newStats)
      alert('✅ Storage stats updated! Should now show the correct file count.')
    } catch (error) {
      console.error('Force recalculate error:', error)
      alert('❌ Failed to recalculate stats. Check console for details.')
    } finally {
      setLoading(false)
    }
  }

  const getUsedStorage = () => {
    if (!storageStats) return 0
    return storageStats.total_storage_used || storageStats.total_size || 0
  }

  const getStoragePercentage = () => {
    if (!storageStats) return 0
    
    const maxStorage = 500 * 1024 * 1024 // 500MB in bytes
    const usedStorage = storageStats.total_storage_used || storageStats.total_size || 0
    const percentage = Math.min((usedStorage / maxStorage) * 100, 100)
    
    console.log('Storage Debug:', {
      total_storage_used: storageStats.total_storage_used,
      total_size: storageStats.total_size,
      total_files: storageStats.total_files,
      usedStorage,
      maxStorage,
      percentage,
      formatted_used: storageService.formatFileSize(usedStorage)
    })
    
    return percentage
  }

  const getVisualPercentage = () => {
    const actualPercentage = getStoragePercentage()
    if (actualPercentage > 0 && actualPercentage < 1) {
      return 1
    }
    return actualPercentage
  }

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-8">
      {/* Header */}
      <div className="text-center space-y-2">
        <h1 className="text-3xl font-bold text-slate-900">Settings</h1>
        <p className="text-slate-600">Manage your storage, files, and system preferences</p>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
        <div className="flex flex-wrap gap-4 justify-center">
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-3 px-6 py-3 rounded-xl text-sm font-medium transition-all ${
                  activeTab === tab.id
                    ? `bg-${tab.color}-100 text-${tab.color}-700 border border-${tab.color}-200 shadow-sm`
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Storage Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-8">
          {/* Quick Stats */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
                  <Storage className="h-5 w-5 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">Storage Usage</h2>
                  <p className="text-sm text-slate-600">Monitor your data usage and limits</p>
                </div>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={debugStorageCount}
                  className="flex items-center space-x-2 px-3 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium transition-colors"
                  title="Debug storage count discrepancy"
                >
                  <span className="text-sm">🐛</span>
                  <span className="hidden sm:inline">Debug</span>
                </button>
                <button
                  onClick={forceRecalculateWithCorrectCount}
                  disabled={loading}
                  className="flex items-center space-x-2 px-3 py-2 bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white rounded-lg text-sm font-medium transition-colors"
                  title="Fix storage count with correct total"
                >
                  <span className="text-sm">🔧</span>
                  <span className="hidden sm:inline">Fix Count</span>
                </button>
                <button
                  onClick={forceRefreshStats}
                  disabled={loading}
                  className="flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {loading ? (
              <div className="space-y-4">
                <div className="animate-pulse">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-medium text-slate-700">Storage Usage</span>
                    <div className="h-4 bg-slate-200 rounded w-24"></div>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-4">
                    <div className="bg-slate-300 h-4 rounded-full w-1/3"></div>
                  </div>
                </div>
              </div>
            ) : storageStats ? (
              <div className="space-y-6">
                {/* Storage Usage Bar */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-slate-700">Storage Usage</span>
                    <div className="text-right">
                      <div className="text-sm font-semibold text-slate-900">
                        {storageService.formatFileSize(getUsedStorage())} / 500 MB
                      </div>
                      <div className="text-xs text-slate-500">
                        {getStoragePercentage().toFixed(1)}% used • {storageService.formatFileSize(500 * 1024 * 1024 - getUsedStorage())} remaining
                      </div>
                    </div>
                  </div>

                  <div className="relative">
                    <div className="w-full bg-slate-200/80 rounded-full h-4 overflow-hidden shadow-inner">
                      <div
                        className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full transition-all duration-1000 ease-out shadow-sm"
                        style={{
                          width: `${getVisualPercentage()}%`
                        }}
                      ></div>
                    </div>
                  </div>
                </div>

                {/* Storage Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-gradient-to-br from-blue-50 to-blue-100/50 rounded-xl p-6 border border-blue-200/60">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center">
                        <FileText className="h-4 w-4 text-white" />
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-blue-900">{storageStats.total_files}</div>
                        <div className="text-xs text-blue-600 font-medium">Total Files</div>
                      </div>
                    </div>
                    <div className="text-xs text-blue-700 opacity-75">Documents uploaded</div>
                  </div>

                  <div className="bg-gradient-to-br from-indigo-50 to-indigo-100/50 rounded-xl p-6 border border-indigo-200/60">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center">
                        <Storage className="h-4 w-4 text-white" />
                      </div>
                      <div className="text-right">
                        <div className="text-lg font-bold text-indigo-900">{storageService.formatFileSize(getUsedStorage())}</div>
                        <div className="text-xs text-indigo-600 font-medium">Data Size</div>
                      </div>
                    </div>
                    <div className="text-xs text-indigo-700 opacity-75">Storage consumed</div>
                  </div>

                  <div className="bg-gradient-to-br from-purple-50 to-purple-100/50 rounded-xl p-6 border border-purple-200/60">
                    <div className="flex items-center justify-between mb-4">
                      <div className="w-8 h-8 bg-purple-500 rounded-lg flex items-center justify-center">
                        <Calendar className="h-4 w-4 text-white" />
                      </div>
                      <div className="text-right">
                        <div className="text-sm font-bold text-purple-900">
                          {new Date(storageStats.updated_at).toLocaleDateString('en-US', { 
                            month: 'long', 
                            day: 'numeric' 
                          })}
                        </div>
                        <div className="text-xs text-purple-600 font-medium">Last Updated</div>
                      </div>
                    </div>
                    <div className="text-xs text-purple-700 opacity-75">
                      {new Date(storageStats.updated_at).toLocaleTimeString('en-US', { 
                        hour: '2-digit', 
                        minute: '2-digit',
                        hour12: true 
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 space-y-4">
                <p className="text-slate-500">Unable to load storage statistics</p>
                <button
                  onClick={forceRefreshStats}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                >
                  Retry Loading Stats
                </button>
              </div>
            )}
          </div>

          {/* Storage Overview Component */}
          <StorageOverview onDataUpdate={handleDataUpdate} />
        </div>
      )}

      {/* File Manager Tab */}
      {activeTab === 'files' && (
        <FileListViewer onFileDeleted={handleFileDeleted} />
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && (
        <div className="space-y-8">
          <StorageOverview onDataUpdate={handleDataUpdate} />
          
          {/* File Management Guidelines */}
          <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
            <div className="text-center mb-6">
              <h3 className="font-semibold text-slate-800 text-lg mb-2">File Management Guidelines</h3>
              <p className="text-sm text-slate-600">Best practices for managing your documents</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h3 className="font-semibold text-slate-800 text-sm uppercase tracking-wider">File Specifications</h3>
                <div className="space-y-3">
                  {[
                    { label: "Maximum file size", value: "100 MB per file" },
                    { label: "Supported formats", value: "PDF, TXT, and DOCX files" },
                    { label: "Total storage limit", value: "500 MB per account" },
                  ].map((item, index) => (
                    <div key={index} className="flex justify-between items-center py-2 border-b border-slate-100">
                      <span className="text-sm text-slate-600">{item.label}</span>
                      <span className="text-sm font-medium text-slate-900">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="font-semibold text-slate-800 text-sm uppercase tracking-wider">Performance Tips</h3>
                <div className="space-y-3">
                  {[
                    { label: "Text extraction", value: "Automatic for all formats" },
                    { label: "AI embedding", value: "Generated for search optimization" },
                    { label: "Duplicate detection", value: "Prevents redundant storage" },
                  ].map((item, index) => (
                    <div key={index} className="flex justify-between items-center py-2 border-b border-slate-100">
                      <span className="text-sm text-slate-600">{item.label}</span>
                      <span className="text-sm font-medium text-slate-900">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* System Info Tab */}
      {activeTab === 'system' && (
        <AIDiagnostics />
      )}
    </div>
  )
}
