import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useStore } from '../lib/store';
import { host } from '../host';
import { workspace } from '../workspace';
import { openNewProject } from './NewProjectDialog';
import { importZip } from './TitleBar';

/** What the editor shows when no project is open: ways to open one. */
export function StartPage() {
  const projects = useStore(workspace.store, (s) => s.projects);
  const store = host().projects;
  const onDisk = store.kind === 'disk';

  return (
    <Box className="start-page">
      <Box sx={{ width: 'min(640px, 100%)' }}>
        <Typography variant="h5" sx={{ mb: 0.5 }}>
          No project is open
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 2 }}>
          {onDisk ? 'Each project is a folder on this computer, a Vite project that also runs with npm.' : 'Projects are kept in this browser.'}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mb: 3 }}>
          <Button variant="contained" color="primary" onClick={openNewProject} sx={{ bgcolor: 'primary.dark' }}>
            New project…
          </Button>
          {store.pickExisting && (
            <Button variant="outlined" color="inherit" onClick={() => void workspace.openExisting()}>
              Open folder…
            </Button>
          )}
          <Button variant="outlined" color="inherit" onClick={importZip}>
            Import .zip…
          </Button>
        </Stack>
        {projects.length > 0 && (
          <>
            <Typography variant="overline" color="text.secondary">
              {onDisk ? 'Recent' : 'Projects'}
            </Typography>
            <List dense disablePadding>
              {projects.map((p) => (
                <ListItemButton key={p.id} onClick={() => void workspace.openProject(p.id)} sx={{ borderRadius: 1 }}>
                  <ListItemText
                    primary={p.name}
                    secondary={onDisk ? p.id : `Changed ${new Date(p.updatedAt).toLocaleString()}`}
                    slotProps={{ secondary: { noWrap: true } }}
                  />
                </ListItemButton>
              ))}
            </List>
          </>
        )}
      </Box>
    </Box>
  );
}
