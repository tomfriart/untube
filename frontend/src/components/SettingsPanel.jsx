import { useState, useEffect } from 'react'
import { API } from '../utils'
import { SettingsSearch, SettingsTabBar } from './settings/shared'
import {
  PageDownloads, PagePlayback, PageChannels, PageTags,
  PageRules, PageAppearance, PageSystem,
} from './settings/pages'

export function SettingsPanel({
  settings, channels, sortedChannels, updS, updCh, rmCh,
  openBrowse, setShowAdd, editCh, setEditCh, checkNow, checking,
  settingsPage, setSettingsPage, onRefresh,
}) {
  const [storage, setStorage] = useState({})
  useEffect(() => {
    fetch(`${API}/api/storage`).then(r => r.ok ? r.json() : {}).then(setStorage).catch(() => {})
  }, [])

  const renderPage = () => {
    switch (settingsPage) {
      case 'downloads':  return <PageDownloads settings={settings} updS={updS} checkNow={checkNow} checking={checking} />
      case 'playback':   return <PagePlayback  settings={settings} updS={updS} />
      case 'channels':   return <PageChannels  channels={channels} sortedChannels={sortedChannels} storage={storage} updCh={updCh} rmCh={rmCh} openBrowse={openBrowse} setShowAdd={setShowAdd} editCh={editCh} setEditCh={setEditCh} settings={settings} />
      case 'tags':       return <PageTags />
      case 'rules':      return <PageRules />
      case 'appearance': return <PageAppearance settings={settings} updS={updS} />
      case 'system':     return <PageSystem onRefresh={onRefresh} />
      default: return null
    }
  }

  return (
    <div className="settings-container">
      <SettingsSearch onSelect={setSettingsPage} />
      <SettingsTabBar activeTab={settingsPage} onTabChange={setSettingsPage} />
      {renderPage()}
    </div>
  )
}
