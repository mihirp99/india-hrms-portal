"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import type { DocumentListFilter } from "@/modules/documents/schema";

export default function DocumentSearch({ filter, search }: { filter: DocumentListFilter; search: string }) {
  const router = useRouter();
  const [value, setValue] = useState(search);

  function submit() {
    const params = new URLSearchParams();
    if (filter !== "all") params.set("filter", filter);
    const q = value.replace(/\s+/g, " ").trim();
    if (q) params.set("q", q);
    const qs = params.toString();
    router.push(qs ? `/modules/documents?${qs}` : "/modules/documents");
  }

  return (
    <Stack
      component="form"
      direction={{ xs: "column", sm: "row" }}
      spacing={1}
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <TextField
        label="Search documents"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        size="small"
        fullWidth
        slotProps={{ htmlInput: { maxLength: 80 } }}
      />
      <Button type="submit" variant="outlined" color="secondary">
        Search
      </Button>
    </Stack>
  );
}
