"use client";

import { useState } from "react";
import Link from "next/link";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Typography from "@mui/material/Typography";
import AccountCircle from "@mui/icons-material/AccountCircle";
import Logout from "@mui/icons-material/Logout";

interface Props {
  name: string;
  email: string;
  roleLabel: string;
  logoutAction: () => Promise<void>;
}

/** Avatar menu for the signed-in person: name, role, profile, and sign out. */
export default function ProfileMenu({ name, email, roleLabel, logoutAction }: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = Boolean(anchor);

  return (
    <>
      <IconButton
        onClick={(event) => setAnchor(event.currentTarget)}
        aria-label="Account menu"
        aria-haspopup="true"
        aria-expanded={open ? "true" : undefined}
        sx={{ p: 0.25 }}
      >
        <Avatar sx={{ width: 36, height: 36, bgcolor: "secondary.main", color: "secondary.contrastText", fontSize: 15 }}>
          {name.charAt(0).toUpperCase()}
        </Avatar>
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { minWidth: 240, mt: 1 } } }}
      >
        <Box sx={{ px: 2, py: 1.25 }}>
          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
            {name}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
            {email}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {roleLabel}
          </Typography>
        </Box>
        <Divider />
        <MenuItem component={Link} href="/modules/my-profile" onClick={() => setAnchor(null)}>
          <ListItemIcon>
            <AccountCircle fontSize="small" />
          </ListItemIcon>
          My profile
        </MenuItem>
        <MenuItem
          onClick={() => setAnchor(null)}
          sx={{ p: 0 }}
        >
          <Box component="form" action={logoutAction} sx={{ width: "100%" }}>
            <Box
              component="button"
              type="submit"
              sx={{
                display: "flex",
                alignItems: "center",
                width: "100%",
                border: 0,
                bgcolor: "transparent",
                color: "inherit",
                font: "inherit",
                cursor: "pointer",
                px: 2,
                py: 0.75,
                textAlign: "left",
              }}
            >
              <ListItemIcon>
                <Logout fontSize="small" />
              </ListItemIcon>
              Sign out
            </Box>
          </Box>
        </MenuItem>
      </Menu>
    </>
  );
}
