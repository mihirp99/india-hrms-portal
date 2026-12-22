import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import CompanyPoliciesTabs from "../CompanyPoliciesTabs";
import { directoryHref, hasDirectoryFilters, parseDirectoryFilters } from "@/modules/directory/filters";
import { listDirectory, listDirectoryDepartments } from "@/modules/directory/queries";
export const metadata: Metadata = { title: "Employee directory" };

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

export default async function DirectoryPage({ searchParams }: PageProps<"/modules/directory">) {
  await requireModule("directory");
  const filters = parseDirectoryFilters(await searchParams);
  const [{ rows, total, pages }, departments] = await Promise.all([listDirectory(filters), listDirectoryDepartments()]);
  const page = Math.min(filters.page, pages);
  const filtered = hasDirectoryFilters(filters);

  return (
    <Stack spacing={3}>
      <CompanyPoliciesTabs />
      <Box>
        <Typography variant="h4" component="h1">
          Employee directory
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          Find a colleague by name, employee code, work email or department. This list is read-only and shows people who have not left. The work email is the contact shown here. Phone, personal email, address and identity documents are not shown.
        </Typography>
      </Box>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box
          component="form"
          method="get"
          action="/modules/directory"
          aria-label="Search the directory"
          sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr auto" }, alignItems: "end" }}
        >
          <TextField name="q" label="Search name, code, work email or department" defaultValue={filters.q} size="small" />
          <TextField name="department" label="Department" select defaultValue={filters.departmentId} size="small" slotProps={selectProps}>
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </TextField>
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button type="submit" variant="contained">
              Search
            </Button>
            {filtered && (
              <LinkButton href="/modules/directory" variant="text" color="secondary">
                Clear
              </LinkButton>
            )}
          </Box>
        </Box>
      </Paper>

      {rows.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>{filtered ? "No colleagues match this search." : "No colleagues to show yet."}</Typography>
          <Typography variant="body2" color="text.secondary">
            {filtered ? "Try a different name, or clear the search." : "People appear here once HR adds them in Employee master."}
          </Typography>
        </Paper>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" aria-live="polite">
            {total} colleague{total === 1 ? "" : "s"}
            {filtered ? " match" : ""}, page {page} of {pages}
          </Typography>
          <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
            <Table size="small" aria-label="Employee directory">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Department</TableCell>
                  <TableCell>Designation</TableCell>
                  <TableCell>Location</TableCell>
                  <TableCell>Work email</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {r.name}
                      <Typography variant="caption" color="text.secondary" component="div">
                        {r.employeeCode}
                      </Typography>
                    </TableCell>
                    <TableCell>{r.department}</TableCell>
                    <TableCell>{r.designation}</TableCell>
                    <TableCell>{r.location}</TableCell>
                    <TableCell sx={{ overflowWrap: "anywhere" }}>{r.workEmail}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Stack component="ul" spacing={1.5} sx={{ display: { xs: "flex", md: "none" }, listStyle: "none", p: 0, m: 0 }} aria-label="Employee directory">
            {rows.map((r) => (
              <Paper component="li" key={r.id} variant="outlined" sx={{ p: 2 }}>
                <Typography sx={{ fontWeight: 700 }}>{r.name}</Typography>
                <Typography variant="caption" color="text.secondary" component="div">
                  {r.employeeCode}
                </Typography>
                <Typography variant="body2">
                  {r.designation} · {r.department}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {r.location}
                </Typography>
                <Typography variant="body2" sx={{ overflowWrap: "anywhere", mt: 0.5 }}>
                  {r.workEmail}
                </Typography>
              </Paper>
            ))}
          </Stack>
          {pages > 1 && (
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
              <LinkButton href={directoryHref(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
                Previous
              </LinkButton>
              <Typography variant="body2">
                Page {page} of {pages}
              </Typography>
              <LinkButton href={directoryHref(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
                Next
              </LinkButton>
            </Stack>
          )}
        </>
      )}
    </Stack>
  );
}
