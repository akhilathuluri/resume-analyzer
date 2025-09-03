# 📁 Folder Organization Feature

## Overview
The AI Resume Analyzer now supports folder organization to help you categorize and manage your candidate resumes efficiently. This feature allows you to create folders and upload resumes directly to specific folders.

## 🚀 Features

### Folder Management
- **Create Folders**: Create new folders to organize your resumes
- **Folder Navigation**: Navigate through folders with breadcrumb navigation
- **Delete Empty Folders**: Remove folders that contain no resumes or subfolders
- **Hierarchical Structure**: Support for nested folder organization (future enhancement)

### Resume Organization
- **Upload to Folders**: Upload resumes directly to the current folder
- **Folder-Specific Views**: View only resumes in the current folder
- **Mixed Display**: Folders and resumes are displayed together in a unified grid

### User Interface
- **Breadcrumb Navigation**: Easy navigation with Home → Folder → Subfolder paths
- **Visual Distinction**: Folders display with amber/orange theme, resumes with blue theme
- **Folder Icons**: Clear visual indicators for folders vs. documents
- **Hover Effects**: Interactive hover states for better user experience

## 📋 Database Schema

### New Table: `folders`
```sql
CREATE TABLE folders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  path TEXT NOT NULL, -- Full path for nested folders
  parent_folder_id UUID REFERENCES folders(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT unique_folder_name_per_parent UNIQUE (user_id, parent_folder_id, name)
);
```

### Updated Table: `resumes`
```sql
ALTER TABLE resumes 
ADD COLUMN folder_id UUID REFERENCES folders(id) ON DELETE SET NULL;
```

## 🛠️ Setup Instructions

### 1. Database Migration
Run the following migration in your Supabase SQL editor:

```sql
-- Copy and paste the contents of:
-- supabase/migrations/20250816000000_add_folder_support.sql
```

### 2. Row Level Security
The migration automatically sets up RLS policies to ensure users can only access their own folders.

### 3. Features Available
- ✅ Create folders
- ✅ Navigate into folders  
- ✅ Upload resumes to current folder
- ✅ Display folders and resumes together
- ✅ Delete empty folders
- ✅ Breadcrumb navigation
- ✅ Folder-aware pagination
- ✅ Preserved existing functionality

## 🎯 Usage

### Creating Folders
1. Navigate to the Files page
2. Click the "New Folder" button in the breadcrumb area
3. Enter a folder name
4. Click "Create Folder"

### Organizing Resumes
1. Navigate to the desired folder
2. Upload resumes using drag & drop or the upload area
3. Resumes will be automatically associated with the current folder

### Navigation
1. Use breadcrumb navigation to move between folders
2. Click "Back" button or breadcrumb items to navigate up
3. Click on folder cards to enter folders

## 🔧 Technical Implementation

### State Management
- `currentFolderId`: Tracks the currently viewed folder
- `currentFolderPath`: Array representing the breadcrumb path
- `folders`: Array of folders in the current directory

### Key Functions
- `fetchFolders()`: Loads folders for current directory
- `createFolder()`: Creates a new folder
- `navigateToFolder()`: Enters a folder
- `navigateBack()`: Goes to parent folder
- `deleteFolder()`: Removes empty folders

### Database Queries
- Folders and resumes are filtered by current folder ID
- NULL folder_id represents items in the root directory
- Pagination accounts for both folders and resumes

## 🔐 Security
- Row Level Security (RLS) ensures users only see their own folders
- Circular reference prevention in folder hierarchy
- Unique folder names within the same parent directory

## 🎨 UI/UX Design
- **Folders**: Amber/orange gradient theme with folder icons
- **Resumes**: Existing blue theme maintained
- **Breadcrumbs**: Clear navigation path with Home → Folder structure
- **Animations**: Smooth transitions and hover effects
- **Responsive**: Works on all device sizes

## 📱 Responsive Design
- Mobile-first approach maintained
- Breadcrumbs adapt to smaller screens
- Touch-friendly folder navigation
- Consistent experience across devices

## 🔄 Backward Compatibility
- Existing resumes without folder_id are shown in root directory
- All existing functionality preserved
- No breaking changes to current workflows

## 🚀 Future Enhancements
- Move resumes between folders
- Folder rename functionality  
- Bulk folder operations
- Folder search and filtering
- Export entire folders
- Folder sharing capabilities

## 🐛 Troubleshooting

### Common Issues
1. **Folders not appearing**: Ensure database migration is applied
2. **Permission errors**: Check RLS policies are correctly set
3. **Upload not working**: Verify folder_id is being set correctly

### Support
If you encounter issues with the folder feature, check:
1. Database migration status
2. Console errors in browser dev tools
3. Network requests in the Network tab
4. RLS policy configuration in Supabase

---

**Note**: This feature maintains full backward compatibility with existing resume management functionality while adding powerful organization capabilities.
