"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function RegisterRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/?auth=register");
  }, [router]);

  return null;
}
