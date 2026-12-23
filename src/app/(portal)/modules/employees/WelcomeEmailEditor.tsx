"use client";

import { useState } from "react";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { WELCOME_BODY_TEMPLATE, WELCOME_SUBJECT_TEMPLATE } from "@/modules/onboarding/welcome";

export default function WelcomeEmailEditor({ defaultSend = true }: { defaultSend?: boolean }) {
  const [send, setSend] = useState(defaultSend);

  return (
    <Box sx={{ gridColumn: { md: "1 / -1" } }}>
      <FormControlLabel
        control={<Checkbox name="sendWelcome" checked={send} onChange={(event) => setSend(event.target.checked)} />}
        label="Send a welcome email"
      />
      {send && (
        <Stack spacing={2} sx={{ mt: 1.5 }}>
          <Typography variant="body2" color="text.secondary">
            Edit the template and add anything else this person should know. Placeholders such as {"{{firstName}}"} are filled in when the email is sent. The temporary password is never included.
          </Typography>
          <TextField name="welcomeSubject" label="Subject" defaultValue={WELCOME_SUBJECT_TEMPLATE} fullWidth required />
          <TextField
            name="welcomeBody"
            label="Welcome email"
            defaultValue={WELCOME_BODY_TEMPLATE}
            fullWidth
            required
            multiline
            minRows={12}
          />
        </Stack>
      )}
    </Box>
  );
}
