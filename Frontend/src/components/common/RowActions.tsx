import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';

interface RowActionsProps {
  onEdit?: () => void;
  onDelete?: () => void;
  editLabel?: string;
  deleteLabel?: string;
}

// The standard "Edit" and "Delete" buttons used at the end of table rows.
export const RowActions: React.FC<RowActionsProps> = ({ onEdit, onDelete, editLabel = 'Edit', deleteLabel = 'Delete' }) => (
  <>
    {onEdit && (
      <button
        type="button"
        onClick={onEdit}
        title={editLabel}
        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800"
      >
        <Pencil className="h-3.5 w-3.5" />
        <span>{editLabel}</span>
      </button>
    )}
    {onDelete && (
      <button
        type="button"
        onClick={onDelete}
        title={deleteLabel}
        className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>{deleteLabel}</span>
      </button>
    )}
  </>
);
