"use client";

import { signOut } from "next-auth/react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import Link from "next/link";

interface NavProps {
  session: any; // Replace with proper type if available
}

export default function Nav({ session }: NavProps) {
  return (
    <nav className="flex w-full items-center justify-between px-12 py-6">
      {session ? (
        <Link href="/home" className="font-semibold text-2xl">
          scren
        </Link>
      ) : (
        <h1 className="font-semibold text-2xl">scren</h1>
      )}
      {session && (
        <div className="flex items-center gap-4">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <img
                className="w-8 h-8 border border-gray-200 rounded-full cursor-pointer"
                src={`https://api.dicebear.com/9.x/initials/svg?seed=${encodeURIComponent(
                  session?.user?.name || "User",
                )}`}
                alt="User avatar"
              />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                side="bottom"
                align="end"
                className="bg-white border-2 border-gray-200 rounded-xl p-1 z-10"
              >
                <DropdownMenu.Item className="px-2 flex flex-col py-1.5 pb-2">
                  <span className="text-sm font-medium text-gray-800">
                    {session?.user?.name}
                  </span>
                  <span className="text-xs text-gray-500">
                    {session?.user?.email}
                  </span>
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  onClick={() => signOut()}
                  className="px-3 py-1 text-sm cursor-pointer border border-red-100 hover:bg-red-100 rounded-md flex items-center bg-red-50 text-red-700 font-medium"
                >
                  Sign out
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      )}
    </nav>
  );
}
