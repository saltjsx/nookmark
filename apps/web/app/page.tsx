"use client"

import Image from "next/image"
import Link from "next/link"
import { buttonVariants } from "@workspace/ui/components/button"
import { ArrowRight02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

export default function Page() {
  return (
    <div className="flex min-h-svh items-center justify-center p-6">
      <div className="flex flex-col items-center gap-8 text-center">
        <Image
          src="/nookmark.png"
          alt="nookmark"
          width={48}
          height={48}
          priority
        />
        <div className="flex flex-col gap-2">
          <h1 className="text-xl font-medium tracking-tight">nookmark</h1>
          <p className="text-muted-foreground max-w-[260px] text-[13px] leading-relaxed">
            Save bookmarks from the Chrome extension. Manage them here.
          </p>
        </div>
        <Link
          href="/sign-in"
          className={buttonVariants({ size: "lg" })}
        >
          Sign in
          <HugeiconsIcon icon={ArrowRight02Icon} size={14} />
        </Link>
      </div>
    </div>
  )
}
