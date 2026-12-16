import Box from "@mui/material/Box";
import { LinkButton } from "@/components/LinkButton";
import Typography from "@mui/material/Typography";

export default function NotFound() {
  return (
    <Box component="main" sx={{ minHeight: "100vh", display: "grid", placeItems: "center", p: 2, textAlign: "center" }}>
      <Box>
        <Typography variant="h3" component="h1">
          Page not found
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
          That page does not exist or has moved.
        </Typography>
        <LinkButton href="/" variant="contained">
          Go to my dashboard
        </LinkButton>
      </Box>
    </Box>
  );
}
