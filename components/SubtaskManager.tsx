"use client";

import { useState, useEffect } from "react";
import { trpc } from "@/trpc/client";
import { Plus, Trash2, Edit2, Check, X, GripVertical } from "lucide-react";
import { toast } from "sonner";
import { ClipControls } from "@/components/SongPlayer";
import { LyricText, useReadingsToggle } from "@/components/LyricText";
import { LineStepper, ViewToggle, useLinesView } from "@/components/LineStepper";
import type { Segment } from "@/lib/lyrics/readings";
import { AudioRecorder } from "@/components/AudioRecorder";
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';

interface Subtask {
  id: string;
  title: string;
  description?: string;
  completed: boolean;
  order: number;
}

interface SubtaskManagerProps {
  goalId: string;
  subtasks: Subtask[];
  youtubeDescription?: string;
  /** Pronunciation guide per stanza id, when the lyrics are in a script that needs one. */
  readings?: Record<string, Segment[][]> | null;
  /** What one item is called in the heading. */
  heading?: string;
}

export function SubtaskManager({ goalId, subtasks, youtubeDescription, readings, heading = "Tasks" }: SubtaskManagerProps) {
  const utils = trpc.useUtils();
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskDescription, setNewTaskDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  
  // YouTube stanza edit states
  const [editYtText, setEditYtText] = useState("");
  const [editYtStart, setEditYtStart] = useState("");
  const [editYtEnd, setEditYtEnd] = useState("");
  const [isEditingYtStanza, setIsEditingYtStanza] = useState(false);

  const [localSubtasks, setLocalSubtasks] = useState(subtasks);

  const [showReadings, toggleReadings] = useReadingsToggle();
  const [view, toggleView] = useLinesView();
  // One at a time, practice picks up at the first line not yet ticked off.
  const [current, setCurrent] = useState(() => Math.max(0, subtasks.findIndex((s) => !s.completed)));

  // Update localSubtasks if subtasks prop changes
  useEffect(() => {
    setLocalSubtasks(subtasks);
  }, [subtasks]);

  const createSubtask = trpc.subtask.create.useMutation({
    onSuccess: () => {
      utils.goal.get.invalidate(goalId);
      setNewTaskTitle("");
      setNewTaskDescription("");
      setIsAddingTask(false);
      setCurrent(Number.MAX_SAFE_INTEGER); // show the new one, which goes last
      toast.success("Subtask added!");
    },
    onError: (err) => {
      toast.error(`Failed to add subtask: ${err.message}`);
    },
  });

  const updateSubtask = trpc.subtask.update.useMutation({
    onSuccess: () => {
      utils.goal.get.invalidate(goalId);
      setEditingId(null);
      toast.success("Subtask updated!");
    },
    onError: (err) => {
      toast.error(`Failed to update subtask: ${err.message}`);
    },
  });

  const deleteSubtask = trpc.subtask.delete.useMutation({
    onSuccess: () => {
      utils.goal.get.invalidate(goalId);
      toast.success("Subtask deleted!");
    },
    onError: (err) => {
      toast.error(`Failed to delete subtask: ${err.message}`);
    },
  });

  const toggleSubtask = trpc.subtask.toggle.useMutation({
    onSuccess: () => {
      utils.goal.get.invalidate(goalId);
    },
    onError: (err) => {
      toast.error(`Failed to toggle subtask: ${err.message}`);
    },
  });

  // Backend reorder mutation
  const reorderSubtasks = trpc.subtask.reorder.useMutation({
    onSuccess: () => {
      utils.goal.get.invalidate(goalId);
      toast.success("Order updated!");
    },
    onError: (err) => {
      toast.error(`Failed to reorder: ${err.message}`);
    },
  });

  const handleAddTask = () => {
    if (!newTaskTitle.trim()) {
      toast.error("Please enter a task title.");
      return;
    }

    createSubtask.mutate({
      goalId,
      title: newTaskTitle.trim(),
      description: newTaskDescription.trim() || undefined,
      order: subtasks.length,
    });
  };

  const handleEditTask = (subtask: Subtask) => {
    setEditingId(subtask.id);
    setEditTitle(subtask.title);
    
    // Check if this is a YouTube stanza
    if (youtubeDescription) {
      try {
        const parsed = JSON.parse(subtask.description || "");
        if (typeof parsed.text === "string") {
          // It's a YouTube stanza
          setIsEditingYtStanza(true);
          setEditYtText(parsed.text || "");
          setEditYtStart(parsed.start || "");
          setEditYtEnd(parsed.end || "");
          return;
        }
      } catch {}
    }
    
    // Regular subtask
    setIsEditingYtStanza(false);
    setEditDescription(subtask.description || "");
  };

  const handleSaveEdit = () => {
    if (!editTitle.trim()) {
      toast.error("Please enter a task title.");
      return;
    }

    let description: string;
    if (isEditingYtStanza) {
      // Save as JSON for YouTube stanza
      description = JSON.stringify({
        text: editYtText.trim(),
        start: editYtStart.trim(),
        end: editYtEnd.trim()
      });
    } else {
      description = editDescription.trim();
    }

    updateSubtask.mutate({
      id: editingId!,
      title: editTitle.trim(),
      description: description || undefined,
    });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditTitle("");
    setEditDescription("");
    setEditYtText("");
    setEditYtStart("");
    setEditYtEnd("");
    setIsEditingYtStanza(false);
  };

  const completedCount = subtasks.filter(task => task.completed).length;
  const totalCount = subtasks.length;
  const completionPercentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const stepping = view === "one" && localSubtasks.length > 1;
  const currentIndex = Math.min(current, localSubtasks.length - 1);

  const buttonClass = "px-3 py-1.5 text-sm rounded-md transition-colors";
  const primaryButtonClass = `${buttonClass} bg-blue-600 text-white hover:bg-blue-700`;
  const secondaryButtonClass = `${buttonClass} bg-gray-200 text-gray-800 hover:bg-gray-300`;

  // Drag and drop handler
  const onDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    const reordered = Array.from(localSubtasks);
    const [removed] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, removed);
    setLocalSubtasks(reordered);
    // Update backend order
    reorderSubtasks.mutate({
      goalId,
      subtaskIds: reordered.map(s => s.id),
    });
  };

  return (
    <div className="bg-white shadow-md rounded-lg p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold text-gray-800">{heading}</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gray-600">
          {localSubtasks.length > 1 && <ViewToggle view={view} onToggle={toggleView} />}
          {readings && (
            <button
              type="button"
              onClick={toggleReadings}
              aria-pressed={showReadings}
              className="px-2 py-1 rounded border hover:bg-gray-50"
            >
              {showReadings ? "Hide pronunciation" : "Show pronunciation"}
            </button>
          )}
          <span>
            {completedCount}/{totalCount} completed ({completionPercentage}%)
          </span>
        </div>
      </div>
      {readings && !showReadings && <p className="text-sm text-gray-500 mb-4">Pronunciation is hidden. Tap or point at a character or word to peek at it, or press the eye button on a line to show all of it.</p>}

      {/* Progress Bar */}
      {totalCount > 0 && (
        <div className="mb-4">
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div 
              className="bg-green-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>
        </div>
      )}

      {stepping && (
        <LineStepper index={currentIndex} count={localSubtasks.length} onChange={setCurrent} noun={heading.replace(/s$/, "")} />
      )}
      <DragDropContext onDragEnd={onDragEnd}>
        <Droppable droppableId="subtasks-droppable">
          {(provided) => (
            // One at a time, the others stay on the page but out of sight, so each keeps its state.
            <div className={stepping ? "mb-4" : "space-y-2 mb-4"} ref={provided.innerRef} {...provided.droppableProps}>
              {localSubtasks.map((subtask, index) => {
                // Try to parse stanza info for YouTube
                let stanza: { text?: string; start?: string; end?: string } = {};
                let isYtStanza = false;
                if (youtubeDescription) {
                  try {
                    const parsed = JSON.parse(subtask.description || "");
                    stanza = parsed;
                    isYtStanza = typeof stanza.text === "string" && Boolean(stanza.start || stanza.end);
                  } catch {
                    stanza = { text: subtask.description };
                  }
                } else {
                  stanza = { text: subtask.description };
                }
                // Helper to parse mm:ss or seconds
                const parseTime = (t?: string) => {
                  if (!t) return 0;
                  if (/^\d+:\d+$/.test(t)) {
                    const [m, s] = t.split(":").map(Number);
                    return m * 60 + s;
                  }
                  return Number(t) || 0;
                };

                return (
                  <Draggable key={subtask.id} draggableId={subtask.id} index={index} isDragDisabled={stepping}>
                    {(draggableProvided, snapshot) => (
                      <div
                        ref={draggableProvided.innerRef}
                        {...draggableProvided.draggableProps}
                        className={`flex items-start gap-3 p-3 border rounded-lg ${
                          subtask.completed ? "bg-green-50 border-green-200" : "bg-gray-50 border-gray-200"
                        } ${snapshot.isDragging ? "ring-2 ring-blue-400" : ""} ${stepping && index !== currentIndex ? "hidden" : ""}`}
                      >
                        {/* Reordering by dragging only makes sense with the whole list on show. */}
                        <div className={`flex items-center mt-1 ${stepping ? "" : "cursor-grab active:cursor-grabbing"}`} {...draggableProvided.dragHandleProps}>
                          {!stepping && <GripVertical size={16} className="text-gray-400 mr-2" />}
                          <button
                            onClick={() => toggleSubtask.mutate(subtask.id)}
                            className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                              subtask.completed
                                ? "bg-green-500 border-green-500 text-white"
                                : "border-gray-300 hover:border-green-400"
                            }`}
                          >
                            {subtask.completed && <Check size={12} />}
                          </button>
                        </div>
                        <div className="flex-1 min-w-0">
                          {editingId === subtask.id ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full px-2 py-1 border rounded text-sm"
                                placeholder="Task title"
                              />
                              {isEditingYtStanza ? (
                                <>
                                  <textarea
                                    value={editYtText}
                                    onChange={(e) => setEditYtText(e.target.value)}
                                    className="w-full px-2 py-1 border rounded text-xl resize-none"
                                    rows={4}
                                    placeholder="Lyrics"
                                  />
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={editYtStart}
                                      onChange={(e) => setEditYtStart(e.target.value)}
                                      className="w-1/2 px-2 py-1 border rounded text-sm"
                                      placeholder="Start (mm:ss or seconds)"
                                    />
                                    <input
                                      type="text"
                                      value={editYtEnd}
                                      onChange={(e) => setEditYtEnd(e.target.value)}
                                      className="w-1/2 px-2 py-1 border rounded text-sm"
                                      placeholder="End (mm:ss or seconds)"
                                    />
                                  </div>
                                </>
                              ) : (
                                <textarea
                                  value={editDescription}
                                  onChange={(e) => setEditDescription(e.target.value)}
                                  className="w-full px-2 py-1 border rounded text-sm resize-none"
                                  rows={2}
                                  placeholder="Description (optional)"
                                />
                              )}
                              <div className="flex gap-2">
                                <button
                                  onClick={handleSaveEdit}
                                  disabled={updateSubtask.isPending}
                                  className={primaryButtonClass}
                                >
                                  <Check size={14} className="mr-1" />
                                  Save
                                </button>
                                <button
                                  onClick={handleCancelEdit}
                                  className={secondaryButtonClass}
                                >
                                  <X size={14} className="mr-1" />
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <h3 className={`font-medium ${subtask.completed ? "line-through text-gray-500" : "text-gray-800"}`}>
                                {subtask.title}
                              </h3>
                              {/* The clip plays in the song's video at the top of the page. */}
                              {isYtStanza ? (
                                <div className="mt-3">
                                  <LyricText
                                    text={stanza.text ?? ""}
                                    lines={readings?.[subtask.id]}
                                    show={showReadings}
                                    done={subtask.completed}
                                    controls={
                                      stanza.start && stanza.end ? (
                                        <ClipControls id={subtask.id} start={parseTime(stanza.start)} end={parseTime(stanza.end)} />
                                      ) : undefined
                                    }
                                  />
                                </div>
                              ) : (
                                stanza.text && (
                                  <div className="mt-3">
                                    <LyricText text={stanza.text} lines={readings?.[subtask.id]} show={showReadings} done={subtask.completed} />
                                  </div>
                                )
                              )}
                              {isYtStanza && stanza.start && stanza.end && (
                                <div className="mt-2">
                                  <AudioRecorder subtaskId={subtask.id} />
                                </div>
                              )}
                            </>
                          )}
                        </div>
                        {editingId !== subtask.id && (
                          <div className="flex gap-1">
                            <button
                              onClick={() => handleEditTask(subtask)}
                              className="p-1 text-gray-500 hover:text-blue-600"
                              aria-label="Edit task"
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => deleteSubtask.mutate(subtask.id)}
                              disabled={deleteSubtask.isPending}
                              className="p-1 text-gray-500 hover:text-red-600"
                              aria-label="Delete task"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </Draggable>
                );
              })}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      </DragDropContext>

      {/* Add New Task */}
      {isAddingTask ? (
        <div className="space-y-3 p-3 border rounded-lg bg-blue-50 border-blue-200">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            className="w-full px-3 py-2 border rounded"
            placeholder="Task title"
            autoFocus
          />
          <textarea
            value={newTaskDescription}
            onChange={(e) => setNewTaskDescription(e.target.value)}
            className="w-full px-3 py-2 border rounded resize-none"
            rows={2}
            placeholder="Description (optional)"
          />
          <div className="flex gap-2">
            <button
              onClick={handleAddTask}
              disabled={createSubtask.isPending}
              className={primaryButtonClass}
            >
              <Plus size={14} className="mr-1" />
              Add Task
            </button>
            <button
              onClick={() => {
                setIsAddingTask(false);
                setNewTaskTitle("");
                setNewTaskDescription("");
              }}
              className={secondaryButtonClass}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setIsAddingTask(true)}
          className={`${primaryButtonClass} w-full justify-center flex items-center`}
        >
          <Plus size={16} className="mr-2" />
          Add New Task
        </button>
      )}
    </div>
  );
} 