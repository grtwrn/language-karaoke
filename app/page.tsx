"use client";

import Link from "next/link";
import { Music, Plus, Video } from "lucide-react";
import { motion } from "framer-motion";
import { trpc } from "@/trpc/client";
import LogoutButton from "@/components/LogoutButton";

export default function SongsPage() {
  const { data: goals, isLoading, error } = trpc.goal.list.useQuery();

  return (
    <motion.main
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="container mx-auto p-6 max-w-3xl"
    >
      <div className="flex flex-wrap justify-between items-center gap-4 mb-8">
        <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
          🎤 Language Karaoke
        </h1>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/goals/language/learn-song"
            className="flex items-center gap-2 px-4 py-2 bg-yellow-100 text-yellow-900 rounded-lg hover:bg-yellow-200 shadow-md font-semibold"
          >
            <Music size={20} />
            Learn a Song
          </Link>
          <Link
            href="/goals/new"
            className="flex items-center gap-2 px-4 py-2 bg-red-100 text-red-900 rounded-lg hover:bg-red-200 shadow-md font-semibold"
          >
            <Video size={20} />
            YouTube Song
          </Link>
        </div>
      </div>

      {isLoading && <p>Loading...</p>}
      {error && <p className="text-red-600">Error: {error.message}</p>}
      {goals && goals.length === 0 && (
        <p className="text-gray-500 text-center py-8">
          No songs yet. <Plus className="inline" size={16} /> Add one to get started!
        </p>
      )}

      <ul className="space-y-4">
        {goals?.map((goal) => {
          const done = goal.subtasks.filter(s => s.completed).length;
          const total = goal.subtasks.length;
          return (
            <li key={goal.id}>
              <Link href={`/goals/${goal.id}`} className="block rounded-lg border p-4 hover:bg-accent transition-all bg-card">
                <div className="flex items-center gap-3">
                  {goal.icon && <span className="text-3xl">{goal.icon}</span>}
                  <div className="flex-1">
                    <h3 className="font-medium text-lg">{goal.name}</h3>
                    {goal.description && (
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{goal.description}</p>
                    )}
                  </div>
                  <span className="text-sm text-gray-500">{done}/{total} stanzas</span>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      <div className="mt-10 max-w-xs">
        <LogoutButton />
      </div>
    </motion.main>
  );
}
