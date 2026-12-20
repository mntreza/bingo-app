import type { AppMode, GridSize } from '../types'
import {
  DownloadIcon,
  ExpandIcon,
  FolderIcon,
  GamepadIcon,
  PencilIcon,
  PlusIcon,
  ResetIcon,
  SaveIcon,
  ShuffleIcon,
  TrophyIcon,
  CopyIcon,
} from './Icons'

interface ControlPanelProps {
  title: string
  onTitleChange: (value: string) => void
  completedPredictions: number
  totalPredictions: number
  progress: number
  bingoCount: number
  celebrate: boolean
  boardCode: string
  saveStatus: 'saved' | 'unsaved'
  lastSavedLabel: string | null
  saving: boolean
  loadingBoard: boolean
  exporting: boolean
  mode: AppMode
  gridSize: GridSize
  freeCenter: boolean
  bulkValue: string
  onCopyCode: () => void
  onSave: () => void
  onLoad: () => void
  onExport: () => void
  onFullscreen: () => void
  onSwitchMode: (mode: AppMode) => void
  onShuffle: () => void
  onReset: () => void
  onNewBoard: () => void
  onGridSize: (size: GridSize) => void
  onFreeCenter: (value: boolean) => void
  onBulkFocus: () => void
  onBulkBlur: () => void
  onBulkChange: (value: string) => void
  onClearAll: () => void
}

export function ControlPanel({
  title,
  onTitleChange,
  completedPredictions,
  totalPredictions,
  progress,
  bingoCount,
  celebrate,
  boardCode,
  saveStatus,
  lastSavedLabel,
  saving,
  loadingBoard,
  exporting,
  mode,
  gridSize,
  freeCenter,
  bulkValue,
  onCopyCode,
  onSave,
  onLoad,
  onExport,
  onFullscreen,
  onSwitchMode,
  onShuffle,
  onReset,
  onNewBoard,
  onGridSize,
  onFreeCenter,
  onBulkFocus,
  onBulkBlur,
  onBulkChange,
  onClearAll,
}: ControlPanelProps) {
  return (
    <aside className="control-panel">
      <div className="panel-primary">
        <label className="field panel-title-field">
          <span>Board Title</span>
          <input
            value={title}
            onChange={(event) => onTitleChange(event.target.value)}
            placeholder="Board Title"
            maxLength={80}
          />
        </label>

        <div className="panel-stats">
          <p className="panel-stat">
            Predictions: {completedPredictions}/{totalPredictions}
          </p>
          <div
            className="progress-track panel-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={totalPredictions}
            aria-valuenow={completedPredictions}
            aria-label="Prediction progress"
          >
            <span className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <p className={`bingo-stat panel-bingo ${bingoCount > 0 ? 'is-hot' : ''} ${celebrate ? 'is-bump' : ''}`} aria-live="polite">
            <TrophyIcon className="stat-trophy" />
            Bingos: {bingoCount}
          </p>
        </div>

        {boardCode ? (
          <div className="board-code-card">
            <div className="board-code-meta">
              <span className="board-code-label">Board Code</span>
              <strong className="board-code-value">{boardCode}</strong>
              <span className={`save-status ${saveStatus === 'saved' ? 'is-saved' : 'is-unsaved'}`}>
                {saveStatus === 'saved' ? 'Saved' : 'Unsaved Changes'}
              </span>
              {lastSavedLabel ? <span className="last-saved">{lastSavedLabel}</span> : null}
            </div>
            <button type="button" className="btn secondary compact-btn" onClick={onCopyCode}>
              <CopyIcon className="btn-icon" />
              Copy Code
            </button>
          </div>
        ) : (
          <p className={`save-status standalone ${saveStatus === 'saved' ? 'is-saved' : 'is-unsaved'}`}>
            {saveStatus === 'saved' ? 'Saved' : 'Unsaved Changes'}
          </p>
        )}

        <div className="panel-actions">
          <button type="button" className="btn primary panel-btn" onClick={onSave} disabled={saving}>
            {saving ? <span className="btn-spinner" aria-hidden="true" /> : <SaveIcon className="btn-icon" />}
            {saving ? 'Saving board...' : 'Save Board'}
          </button>
          <button type="button" className="btn secondary panel-btn" onClick={onLoad} disabled={loadingBoard}>
            {loadingBoard ? <span className="btn-spinner" aria-hidden="true" /> : <FolderIcon className="btn-icon" />}
            {loadingBoard ? 'Loading board...' : 'Load Board'}
          </button>
        </div>
      </div>

      <div className="panel-secondary">
        <div className="panel-actions panel-actions-follow">
          <button type="button" className="btn secondary panel-btn" onClick={onExport} disabled={exporting}>
            {exporting ? <span className="btn-spinner" aria-hidden="true" /> : <DownloadIcon className="btn-icon" />}
            {exporting ? 'Exporting image...' : 'Export Image'}
          </button>
          <button type="button" className="btn secondary panel-btn" onClick={onFullscreen}>
            <ExpandIcon className="btn-icon" />
            Fullscreen
          </button>
        </div>
        <div className="panel-divider" aria-hidden="true" />
        <div className="panel-extra">
          <button
            type="button"
            className={`btn compact-btn ${mode === 'play' ? 'primary' : 'secondary'}`}
            onClick={() => onSwitchMode('play')}
          >
            <GamepadIcon className="btn-icon" />
            Play
          </button>
          <button
            type="button"
            className={`btn compact-btn ${mode === 'edit' ? 'primary' : 'secondary'}`}
            onClick={() => onSwitchMode('edit')}
          >
            <PencilIcon className="btn-icon" />
            Edit
          </button>
          <button type="button" className="btn secondary compact-btn" onClick={onShuffle}>
            <ShuffleIcon className="btn-icon" />
            Shuffle
          </button>
          <button type="button" className="btn danger compact-btn" onClick={onReset}>
            <ResetIcon className="btn-icon" />
            Reset Board
          </button>
          <button type="button" className="btn secondary compact-btn" onClick={onNewBoard}>
            <PlusIcon className="btn-icon" />
            New Board
          </button>
        </div>

        {mode === 'edit' ? (
          <div className="editor-stack panel-editor">
            <fieldset className="field">
              <legend>Grid Size</legend>
              <div className="chip-row">
                {([3, 4, 5] as GridSize[]).map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`btn chip ${gridSize === size ? 'primary' : 'secondary'}`}
                    onClick={() => onGridSize(size)}
                  >
                    {size}×{size}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className={`toggle ${gridSize % 2 === 0 ? 'is-disabled' : ''}`}>
              <input
                type="checkbox"
                checked={freeCenter && gridSize % 2 === 1}
                disabled={gridSize % 2 === 0}
                onChange={(event) => onFreeCenter(event.target.checked)}
              />
              <span>Golden Trophy in the center cell</span>
            </label>

            <label className="field">
              <span>Bulk predictions (one line per cell)</span>
              <textarea
                className="bulk-input"
                value={bulkValue}
                onFocus={onBulkFocus}
                onBlur={onBulkBlur}
                onChange={(event) => onBulkChange(event.target.value)}
                rows={Math.min(gridSize * gridSize, 8)}
                placeholder="Enter your prediction"
              />
            </label>

            <div className="editor-actions">
              <button type="button" className="btn primary" onClick={() => onSwitchMode('play')}>
                Save & Play
              </button>
              <button type="button" className="btn danger" onClick={onClearAll}>
                Clear All
              </button>
            </div>
          </div>
        ) : null}

        <div className="panel-divider" aria-hidden="true" />
        <div className="panel-hints">
          <p>Click a cell to mark a prediction as completed.</p>
          <p>Drag and drop to rearrange your predictions.</p>
        </div>
      </div>
    </aside>
  )
}
