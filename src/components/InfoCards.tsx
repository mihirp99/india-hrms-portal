import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";

export interface InfoCard {
  title: string;
  text: string;
}

/** Small row of explanatory cards used on role dashboards (no fake numbers - only what is real). */
export default function InfoCards({ heading, cards }: { heading: string; cards: InfoCard[] }) {
  return (
    <Box>
      <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
        {heading}
      </Typography>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: `repeat(${Math.min(cards.length, 3)}, 1fr)` } }}>
        {cards.map((c) => (
          <Card key={c.title}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                {c.title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                {c.text}
              </Typography>
            </CardContent>
          </Card>
        ))}
      </Box>
    </Box>
  );
}
