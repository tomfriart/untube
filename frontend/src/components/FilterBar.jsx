import { memo } from 'react'
import { I } from '../icons'

const FILTERS = ['All', 'New', 'Today', 'This week', 'Unwatched', 'In progress']

export const FilterBar = memo(function FilterBar({
  filter, setFilter, sort, setSort, searchQ, setSearchQ,
  viewMode = 'grid', setViewMode, thumbSize = 'medium', setThumbSize,
}) {
  return (
    <div className="filter-bar">
      <div className="filter-pills">
        {FILTERS.map(f => (
          <button
            key={f}
            className={`filter-pill${filter === f ? ' active' : ''}`}
            onClick={() => setFilter(f)}
          >
            {f}
          </button>
        ))}
      </div>
      <div className="filter-right">
        {setViewMode && (
          <div className="filter-view-toggle" role="group" aria-label="View mode">
            <button
              className={`filter-view-btn${viewMode === 'grid' ? ' active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Grid view"
            ><I.Grid /></button>
            <button
              className={`filter-view-btn${viewMode === 'list' ? ' active' : ''}`}
              onClick={() => setViewMode('list')}
              title="List view"
            ><I.List /></button>
          </div>
        )}
        {setThumbSize && (
          <select
            className="filter-sort filter-thumb-size"
            value={thumbSize}
            onChange={e => setThumbSize(e.target.value)}
            title="Thumbnail size"
          >
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>
        )}
        <div className="filter-search-wrap">
          <I.Search />
          <input
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
            placeholder="Search feed…"
            className="filter-search"
          />
          {searchQ && (
            <button className="filter-search-clear" onClick={() => setSearchQ('')}>
              <I.X />
            </button>
          )}
        </div>
        <select
          className="filter-sort"
          value={sort}
          onChange={e => setSort(e.target.value)}
        >
          <option value="date">Newest first</option>
          <option value="views">Most viewed</option>
          <option value="channel">By channel</option>
        </select>
      </div>
    </div>
  )
})
