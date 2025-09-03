import { useState, useEffect } from 'react'
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LineChart, Line } from 'recharts'
import { Folder, FileType, Calendar, TrendingUp } from 'lucide-react'
import { storageService, type StorageBreakdown } from '../services/storageService'
import { useAuth } from '../contexts/AuthContext'

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#F97316', '#06B6D4', '#84CC16']

interface StorageAnalyticsProps {
  className?: string
  onDataUpdate?: () => void
}

export function StorageAnalytics({ className = '', onDataUpdate }: StorageAnalyticsProps) {
  const { user } = useAuth()
  const [breakdown, setBreakdown] = useState<StorageBreakdown | null>(null)
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'folders' | 'types' | 'timeline' | 'files'>('folders')

  useEffect(() => {
    if (user) {
      loadBreakdown()
    }
  }, [user])

  const loadBreakdown = async () => {
    if (!user) return
    
    setLoading(true)
    try {
      const data = await storageService.getStorageBreakdown(user)
      setBreakdown(data)
      onDataUpdate?.()
    } catch (error) {
      console.error('Error loading storage breakdown:', error)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 p-8 ${className}`}>
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-600">Analyzing storage usage...</p>
        </div>
      </div>
    )
  }

  if (!breakdown) {
    return (
      <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 p-8 ${className}`}>
        <div className="text-center text-slate-500">
          <p>Unable to load storage analytics</p>
          <button
            onClick={loadBreakdown}
            className="mt-4 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  const tabs = [
    { id: 'folders', label: 'By Folder', icon: Folder },
    { id: 'types', label: 'File Types', icon: FileType },
    { id: 'timeline', label: 'Timeline', icon: Calendar },
    { id: 'files', label: 'Large Files', icon: TrendingUp },
  ] as const

  return (
    <div className={`bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden ${className}`}>
      <div className="p-6 border-b border-slate-200">
        <h2 className="text-xl font-semibold text-slate-900 mb-4">Storage Analytics</h2>
        
        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center space-x-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-blue-100 text-blue-700 border border-blue-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="p-6">
        {/* Folders Tab */}
        {activeTab === 'folders' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Pie Chart */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Storage by Folder</h3>
                {breakdown.by_folder.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie
                        data={breakdown.by_folder}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={(entry: any) => `${entry.name}: ${storageService.formatFileSize(entry.total_size)}`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="total_size"
                      >
                        {breakdown.by_folder.map((_entry, index) => (
                          <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(value: any) => storageService.formatFileSize(value as number)} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-500">
                    No folder data available
                  </div>
                )}
              </div>

              {/* Folder Details */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Folder Details</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {breakdown.by_folder.map((folder, index) => (
                    <div key={folder.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div 
                          className="w-4 h-4 rounded-full" 
                          style={{ backgroundColor: COLORS[index % COLORS.length] }}
                        ></div>
                        <div>
                          <p className="font-medium text-slate-900">{folder.name}</p>
                          <p className="text-sm text-slate-500">{folder.file_count} files</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-slate-900">{storageService.formatFileSize(folder.total_size)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* File Types Tab */}
        {activeTab === 'types' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Bar Chart */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Files by Type</h3>
                {breakdown.by_file_type.length > 0 ? (
                  <ResponsiveContainer width="100%" height={250}>
                    <BarChart data={breakdown.by_file_type}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="extension" />
                      <YAxis />
                      <Tooltip 
                        formatter={(value: any, name: any) => [
                          name === 'count' ? `${value} files` : storageService.formatFileSize(value as number),
                          name === 'count' ? 'Count' : 'Size'
                        ]}
                      />
                      <Bar dataKey="count" fill="#3B82F6" />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-64 flex items-center justify-center text-slate-500">
                    No file type data available
                  </div>
                )}
              </div>

              {/* Type Details */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Type Breakdown</h3>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {breakdown.by_file_type.map((type) => (
                    <div key={type.extension} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center space-x-3">
                        <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                          <span className="text-xs font-semibold text-blue-700 uppercase">
                            {type.extension}
                          </span>
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">.{type.extension} files</p>
                          <p className="text-sm text-slate-500">{type.count} files</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-slate-900">{storageService.formatFileSize(type.total_size)}</p>
                        <p className="text-sm text-slate-500">
                          {storageService.formatFileSize(type.total_size / type.count)}/file
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Timeline Tab */}
        {activeTab === 'timeline' && (
          <div className="space-y-6">
            <h3 className="text-lg font-semibold text-slate-900">Upload Activity (Last 30 Days)</h3>
            {breakdown.by_date.length > 0 ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <ResponsiveContainer width="100%" height={250}>
                  <LineChart data={breakdown.by_date}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={(value: any) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    />
                    <YAxis />
                    <Tooltip 
                      labelFormatter={(value: any) => new Date(value).toLocaleDateString()}
                      formatter={(value: any, name: any) => [
                        name === 'count' ? `${value} files` : storageService.formatFileSize(value as number),
                        name === 'count' ? 'Files Uploaded' : 'Data Size'
                      ]}
                    />
                    <Line type="monotone" dataKey="count" stroke="#3B82F6" strokeWidth={2} />
                    <Line type="monotone" dataKey="total_size" stroke="#10B981" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>

                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {breakdown.by_date.map((day) => (
                    <div key={day.date} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div>
                        <p className="font-medium text-slate-900">
                          {new Date(day.date).toLocaleDateString('en-US', { 
                            weekday: 'short', 
                            month: 'short', 
                            day: 'numeric' 
                          })}
                        </p>
                        <p className="text-sm text-slate-500">{day.count} files uploaded</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-slate-900">{storageService.formatFileSize(day.total_size)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="h-64 flex items-center justify-center text-slate-500">
                No upload activity in the last 30 days
              </div>
            )}
          </div>
        )}

        {/* Large Files Tab */}
        {activeTab === 'files' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Largest Files */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Largest Files</h3>
                <div className="space-y-3 max-h-80 overflow-y-auto">
                  {breakdown.largest_files.map((file, index) => (
                    <div key={file.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        <div className="flex-shrink-0 w-6 h-6 bg-orange-100 rounded-full flex items-center justify-center">
                          <span className="text-xs font-bold text-orange-700">#{index + 1}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-900 truncate">{file.filename}</p>
                          <p className="text-sm text-slate-500">
                            {new Date(file.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right ml-4">
                        <p className="font-medium text-slate-900">{storageService.formatFileSize(file.file_size)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Files */}
              <div>
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Recent Files</h3>
                <div className="space-y-3 max-h-80 overflow-y-auto">
                  {breakdown.recent_files.map((file) => (
                    <div key={file.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg">
                      <div className="flex items-center space-x-3 flex-1 min-w-0">
                        <div className="flex-shrink-0 w-6 h-6 bg-green-100 rounded-full flex items-center justify-center">
                          <span className="text-xs">📄</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-slate-900 truncate">{file.filename}</p>
                          <p className="text-sm text-slate-500">
                            {new Date(file.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right ml-4">
                        <p className="font-medium text-slate-900">{storageService.formatFileSize(file.file_size)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
