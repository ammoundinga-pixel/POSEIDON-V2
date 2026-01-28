import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import axios from '../lib/axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { toast } from 'sonner';
import { 
  ChevronLeft, 
  ChevronRight, 
  Save, 
  Send, 
  Clock,
  CheckCircle2,
  XCircle,
  Edit3,
  AlertCircle,
  History,
  Eye,
  Lock,
  Unlock
} from 'lucide-react';
import { DISCIPLINES, ACTIVITIES, SERVICE_TYPES, formatDate } from '../lib/utils';

const getStatusConfig = (status, lastEditedBy = null) => {
  // Business rule: Entry is locked ONLY if validated OR if admin modified it
  const isAdminModified = lastEditedBy !== null && lastEditedBy !== undefined;
  
  // If modified by admin, always show "Modifiée par Admin" status
  if (isAdminModified) {
    return {
      icon: Edit3,
      label: 'Modifiée par Admin',
      color: 'text-orange-600',
      bgColor: 'bg-orange-100',
      variant: 'secondary',
      locked: true  // User cannot edit after admin modification
    };
  }
  
  const configs = {
    draft: {
      icon: Clock,
      label: 'Brouillon',
      color: 'text-gray-500',
      bgColor: 'bg-gray-100',
      variant: 'secondary',
      locked: false  // Editable
    },
    submitted: {
      icon: AlertCircle,
      label: 'En attente',
      color: 'text-yellow-600',
      bgColor: 'bg-yellow-100',
      variant: 'default',
      locked: false  // Editable - user can modify before validation
    },
    validated: {
      icon: CheckCircle2,
      label: 'Validée',
      color: 'text-green-600',
      bgColor: 'bg-green-100',
      variant: 'outline',
      locked: true  // Locked after admin validation
    },
    rejected: {
      icon: XCircle,
      label: 'Rejetée',
      color: 'text-red-600',
      bgColor: 'bg-red-100',
      variant: 'destructive',
      locked: false  // Editable - user can correct and resubmit
    }
  };
  
  // Default: editable (no entry yet or unknown status)
  return configs[status] || {
    icon: Clock,
    label: 'Brouillon',
    color: 'text-gray-500',
    bgColor: 'bg-gray-100',
    variant: 'secondary',
    locked: false
  };
};

const StatusBadge = ({ status, lastEditedBy, size = 'default' }) => {
  const config = getStatusConfig(status, lastEditedBy);
  const Icon = config.icon;
  
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5',
    default: 'text-sm px-3 py-1'
  };
  
  return (
    <Badge variant={config.variant} className={`${config.bgColor} ${config.color} ${sizeClasses[size]} flex items-center gap-1`}>
      <Icon className="h-3 w-3" />
      {config.label}
    </Badge>
  );
};

const TimelineEvent = ({ event, users }) => {
  const getUserName = (userId) => {
    const user = users.find(u => u.id === userId);
    return user ? `${user.first_name} ${user.last_name}` : 'Inconnu';
  };

  const getActionLabel = (action) => {
    const labels = {
      'created': 'Créée',
      'admin_edit': 'Modifiée',
      'admin_delete': 'Supprimée',
      'validated': 'Validée',
      'rejected': 'Rejetée'
    };
    return labels[action] || action;
  };

  return (
    <div className="flex gap-3 pb-3">
      <div className="flex flex-col items-center">
        <div className="w-2 h-2 rounded-full bg-accent mt-2"></div>
        <div className="w-0.5 h-full bg-border"></div>
      </div>
      <div className="flex-1 pb-2">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{getActionLabel(event.action)}</span>
          <span className="text-xs text-muted-foreground">
            {new Date(event.performed_at).toLocaleString('fr-FR')}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          Par {getUserName(event.performed_by)}
        </p>
        {event.reason && (
          <p className="text-sm text-muted-foreground italic mt-1">
            "{event.reason}"
          </p>
        )}
        {event.old_values && event.new_values && (
          <div className="mt-1 text-xs">
            {event.old_values.hours !== event.new_values.hours && (
              <p>
                Heures: <span className="line-through">{event.old_values.hours}h</span>
                {' → '}
                <span className="font-medium">{event.new_values.hours}h</span>
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default function TimeEntryPageEnhanced() {
  const { user } = useAuth();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [timeEntries, setTimeEntries] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('saisie');
  const [myHistory, setMyHistory] = useState([]);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState(null);
  const [entryTimeline, setEntryTimeline] = useState([]);

  useEffect(() => {
    fetchData();
  }, [currentDate]);

  useEffect(() => {
    if (activeTab === 'historique') {
      fetchMyHistory();
    }
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const weekStart = getWeekStart(currentDate);
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);

      // Fetch time entries and projects (required for all users)
      const [entriesRes, projectsRes] = await Promise.all([
        axios.get('/time-entries', {
          params: {
            user_id: user.id,
            start_date: weekStart.toISOString().split('T')[0],
            end_date: weekEnd.toISOString().split('T')[0]
          }
        }),
        axios.get('/projects')
      ]);

      // Fetch users list only for admins/managers (for showing who edited entries)
      // This is optional and won't block page loading if it fails
      try {
        if (user.role !== 'employee') {
          const usersRes = await axios.get('/users');
          setUsers(usersRes.data);
        }
      } catch (e) {
        // Users list is not required for basic functionality
        console.log('Users list not available (may not have permission)');
      }

      // Show all non-archived projects (not just active)
      const availableProjects = projectsRes.data.filter(p => p.status !== 'archived');
      console.log('Available projects:', availableProjects); // Debug log
      setProjects(availableProjects);
      
      // Group entries by project/discipline/activity
      const grouped = groupEntries(entriesRes.data);
      setTimeEntries(grouped);
      
      // If no entries exist, add one empty line to start
      if (grouped.length === 0 && availableProjects.length > 0) {
        setTimeEntries([{
          project_id: '',
          discipline: '',
          activity: '',
          service_type: '',
          isNew: true,
          hours: {},
          entryIds: {},
          statuses: {},
          lastEditedBy: {},
          rejectionReasons: {}
        }]);
      }
    } catch (error) {
      console.error('Failed to fetch data', error);
      toast.error('Erreur lors du chargement');
    } finally {
      setLoading(false);
    }
  };

  const fetchMyHistory = async () => {
    try {
      // Get all my time entries with their history
      const response = await axios.get('/time-entries', {
        params: {
          user_id: user.id
        }
      });
      setMyHistory(response.data);
    } catch (error) {
      console.error('Failed to fetch history', error);
    }
  };

  const fetchEntryTimeline = async (entryId) => {
    try {
      const response = await axios.get('/audit-log', {
        params: {
          entity_type: 'time_entry',
          entity_id: entryId
        }
      });
      setEntryTimeline(response.data);
    } catch (error) {
      console.error('Failed to fetch timeline', error);
    }
  };

  const getWeekStart = (date) => {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  };

  const getWeekDates = () => {
    const start = getWeekStart(currentDate);
    const dates = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      dates.push(date);
    }
    return dates;
  };

  const groupEntries = (entries) => {
    // Group by project, discipline, activity, service_type
    const grouped = [];
    const seen = new Set();

    entries.forEach(entry => {
      const key = `${entry.project_id}-${entry.discipline}-${entry.activity}-${entry.service_type}`;
      if (!seen.has(key)) {
        seen.add(key);
        grouped.push({
          project_id: entry.project_id,
          discipline: entry.discipline,
          activity: entry.activity,
          service_type: entry.service_type,
          isNew: false,
          hours: {},
          entryIds: {},
          statuses: {},
          lastEditedBy: {},
          rejectionReasons: {}
        });
      }
    });

    // Fill in hours for each day
    entries.forEach(entry => {
      const dateKey = entry.date.split('T')[0];
      const groupIndex = grouped.findIndex(g => 
        g.project_id === entry.project_id &&
        g.discipline === entry.discipline &&
        g.activity === entry.activity &&
        g.service_type === entry.service_type
      );

      if (groupIndex !== -1) {
        grouped[groupIndex].hours[dateKey] = entry.hours;
        grouped[groupIndex].entryIds[dateKey] = entry.id;
        grouped[groupIndex].statuses[dateKey] = entry.status;
        grouped[groupIndex].lastEditedBy[dateKey] = entry.last_edited_by;
        grouped[groupIndex].rejectionReasons[dateKey] = entry.rejection_reason;
      }
    });

    return grouped;
  };

  const handleHoursChange = (index, dateStr, value) => {
    const newEntries = [...timeEntries];
    newEntries[index].hours[dateStr] = value;
    setTimeEntries(newEntries);
  };

  const handleSave = async (entry, dateStr) => {
    // Validate hours
    if (!entry.hours[dateStr] || entry.hours[dateStr] === '0' || parseFloat(entry.hours[dateStr]) <= 0) {
      toast.error('Veuillez saisir un nombre d\'heures valide');
      return;
    }

    // Validate required fields for new entries
    if (entry.isNew) {
      if (!entry.project_id) {
        toast.error('Veuillez sélectionner un projet');
        return;
      }
      if (!entry.discipline) {
        toast.error('Veuillez sélectionner une discipline');
        return;
      }
      if (!entry.activity) {
        toast.error('Veuillez sélectionner une activité');
        return;
      }
      if (!entry.service_type) {
        toast.error('Veuillez sélectionner une prestation');
        return;
      }
    }

    // Check if locked (validated or admin-modified)
    const status = entry.statuses?.[dateStr];
    const config = getStatusConfig(status, entry.lastEditedBy?.[dateStr]);
    if (config.locked) {
      const lockReason = entry.lastEditedBy?.[dateStr] 
        ? 'Cette saisie a été modifiée par un admin et ne peut plus être modifiée'
        : 'Cette saisie est validée et ne peut plus être modifiée';
      toast.error(lockReason);
      return;
    }

    try {
      const entryData = {
        project_id: entry.project_id,
        discipline: entry.discipline,
        activity: entry.activity,
        service_type: entry.service_type,
        date: dateStr,
        hours: parseFloat(entry.hours[dateStr]),
        task_description: '',
        day_type: 'présentiel'
      };

      if (entry.entryIds[dateStr]) {
        await axios.put(`/time-entries/${entry.entryIds[dateStr]}`, entryData);
        toast.success('Saisie mise à jour');
      } else {
        const response = await axios.post('/time-entries', entryData);
        const newEntries = [...timeEntries];
        const index = timeEntries.indexOf(entry);
        newEntries[index].entryIds[dateStr] = response.data.id;
        newEntries[index].statuses[dateStr] = 'draft';
        newEntries[index].isNew = false; // Mark as saved
        setTimeEntries(newEntries);
        toast.success('Saisie enregistrée');
      }

      fetchData();
    } catch (error) {
      console.error('Failed to save entry', error);
      const errorMessage = error.response?.data?.detail || 'Erreur lors de la sauvegarde';
      toast.error(errorMessage);
    }
  };

  const handleSubmit = async (entry, dateStr) => {
    const entryId = entry.entryIds[dateStr];
    if (!entryId) {
      toast.error('Veuillez d\'abord enregistrer cette saisie');
      return;
    }

    try {
      await axios.post('/time-entries/submit', {
        entry_ids: [entryId],
        status: 'submitted'
      });
      toast.success('Saisie soumise pour validation');
      fetchData();
    } catch (error) {
      console.error('Failed to submit entry', error);
      toast.error('Erreur lors de la soumission');
    }
  };

  const handleViewDetails = async (entry, dateStr) => {
    const entryId = entry.entryIds[dateStr];
    if (!entryId) return;

    // Find the actual entry
    const fullEntry = {
      ...entry,
      id: entryId,
      date: dateStr,
      hours: entry.hours[dateStr],
      status: entry.statuses?.[dateStr],
      last_edited_by: entry.lastEditedBy?.[dateStr],
      rejection_reason: entry.rejectionReasons?.[dateStr]
    };

    setSelectedEntry(fullEntry);
    await fetchEntryTimeline(entryId);
    setDetailDialogOpen(true);
  };

  const previousWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() - 7);
    setCurrentDate(newDate);
  };

  const nextWeek = () => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 7);
    setCurrentDate(newDate);
  };

  const addNewLine = () => {
    // Ensure projects are available
    if (projects.length === 0) {
      toast.error('Aucun projet disponible. Contactez votre administrateur.');
      return;
    }

    setTimeEntries([...timeEntries, {
      project_id: '',
      discipline: '',
      activity: '',
      service_type: '',
      isNew: true,
      hours: {},
      entryIds: {},
      statuses: {},
      lastEditedBy: {},
      rejectionReasons: {}
    }]);
  };

  const weekDates = getWeekDates();
  const weekStart = weekDates[0];
  const weekEnd = weekDates[6];

  const getProjectName = (projectId) => {
    const project = projects.find(p => p.id === projectId);
    return project ? project.name : projectId;
  };

  // Get disciplines available for a specific project
  const getProjectDisciplines = (projectId) => {
    if (!projectId) return [];
    const project = projects.find(p => p.id === projectId);
    if (!project || !project.disciplines || project.disciplines.length === 0) {
      // Fallback to all disciplines if project has none defined
      return DISCIPLINES.map(d => d.value);
    }
    return project.disciplines;
  };

  const getUserName = (userId) => {
    const user = users.find(u => u.id === userId);
    return user ? `${user.first_name} ${user.last_name}` : 'Inconnu';
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent"></div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-4xl font-heading font-bold tracking-tight mb-2">Saisie du temps</h1>
          <p className="text-muted-foreground">
            Enregistrez vos heures de travail hebdomadaires avec statuts de validation
          </p>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="saisie">
              <Clock className="mr-2 h-4 w-4" />
              Grille de saisie
            </TabsTrigger>
            <TabsTrigger value="historique">
              <History className="mr-2 h-4 w-4" />
              Mon historique
            </TabsTrigger>
          </TabsList>

          {/* Saisie Tab */}
          <TabsContent value="saisie" className="space-y-6 mt-6">
            {/* Week Navigation */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <Button variant="outline" onClick={previousWeek}>
                    <ChevronLeft className="h-4 w-4 mr-2" />
                    Semaine précédente
                  </Button>
                  <div className="text-center">
                    <p className="text-lg font-semibold">
                      {formatDate(weekStart)} - {formatDate(weekEnd)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      Semaine {weekStart.toLocaleDateString('fr-FR', { week: 'numeric' })}
                    </p>
                  </div>
                  <Button variant="outline" onClick={nextWeek}>
                    Semaine suivante
                    <ChevronRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Time Entry Grid */}
            <Card>
              <CardHeader>
                <CardTitle>Grille hebdomadaire</CardTitle>
                <CardDescription>
                  🟢 Validée | 🟡 En attente | 🔴 Rejetée | 🟠 Modifiée | 🔒 Verrouillée
                </CardDescription>
              </CardHeader>
              <CardContent>
                {projects.length === 0 ? (
                  <div className="py-12 text-center">
                    <AlertCircle className="mx-auto h-12 w-12 text-yellow-500 mb-4" />
                    <h3 className="text-lg font-semibold mb-2">Aucun projet disponible</h3>
                    <p className="text-muted-foreground mb-4">
                      Vous ne pouvez pas saisir vos heures car aucun projet actif n'est disponible.
                    </p>
                    <Button variant="outline" onClick={fetchData}>
                      <Clock className="mr-2 h-4 w-4" />
                      Recharger
                    </Button>
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                  <table className="w-full border-collapse">
                    <thead>
                      <tr>
                        <th className="border p-2 bg-secondary text-left min-w-[150px]">Projet</th>
                        <th className="border p-2 bg-secondary text-left min-w-[120px]">Discipline</th>
                        <th className="border p-2 bg-secondary text-left min-w-[100px]">Activité</th>
                        <th className="border p-2 bg-secondary text-left min-w-[120px]">Prestation</th>
                        {weekDates.map(date => (
                          <th key={date.toISOString()} className="border p-2 bg-secondary text-center min-w-[100px]">
                            <div className="text-xs text-muted-foreground">
                              {date.toLocaleDateString('fr-FR', { weekday: 'short' })}
                            </div>
                            <div className="text-sm font-medium">
                              {date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {timeEntries.map((entry, index) => (
                        <tr key={index} className="hover:bg-secondary/50">
                          <td className="border p-2">
                            {entry.isNew ? (
                              <Select
                                value={entry.project_id}
                                onValueChange={(val) => {
                                  const newEntries = [...timeEntries];
                                  newEntries[index].project_id = val;
                                  // Reset dependent fields when project changes
                                  newEntries[index].discipline = '';
                                  newEntries[index].activity = '';
                                  newEntries[index].service_type = '';
                                  setTimeEntries(newEntries);
                                }}
                              >
                                <SelectTrigger className="h-8">
                                  <SelectValue placeholder="Projet" />
                                </SelectTrigger>
                                <SelectContent>
                                  {projects.map(p => (
                                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="text-sm font-medium">{getProjectName(entry.project_id)}</span>
                            )}
                          </td>
                          <td className="border p-2">
                            {entry.isNew ? (
                              <Select
                                value={entry.discipline}
                                onValueChange={(val) => {
                                  const newEntries = [...timeEntries];
                                  newEntries[index].discipline = val;
                                  // Reset dependent fields when discipline changes
                                  newEntries[index].activity = '';
                                  newEntries[index].service_type = '';
                                  setTimeEntries(newEntries);
                                }}
                                disabled={!entry.project_id}
                              >
                                <SelectTrigger className="h-8">
                                  <SelectValue placeholder={entry.project_id ? "Discipline" : "Choisir projet d'abord"} />
                                </SelectTrigger>
                                <SelectContent>
                                  {getProjectDisciplines(entry.project_id).map(d => (
                                    <SelectItem key={d} value={d}>{d}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="text-sm">{entry.discipline}</span>
                            )}
                          </td>
                          <td className="border p-2">
                            {entry.isNew ? (
                              <Select
                                value={entry.activity}
                                onValueChange={(val) => {
                                  const newEntries = [...timeEntries];
                                  newEntries[index].activity = val;
                                  // Reset service_type when activity changes
                                  newEntries[index].service_type = '';
                                  setTimeEntries(newEntries);
                                }}
                                disabled={!entry.discipline}
                              >
                                <SelectTrigger className="h-8">
                                  <SelectValue placeholder={entry.discipline ? "Activité" : "Choisir discipline d'abord"} />
                                </SelectTrigger>
                                <SelectContent>
                                  {ACTIVITIES.map(a => (
                                    <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="text-sm">{entry.activity}</span>
                            )}
                          </td>
                          <td className="border p-2">
                            {entry.isNew ? (
                              <Select
                                value={entry.service_type}
                                onValueChange={(val) => {
                                  const newEntries = [...timeEntries];
                                  newEntries[index].service_type = val;
                                  setTimeEntries(newEntries);
                                }}
                                disabled={!entry.activity}
                              >
                                <SelectTrigger className="h-8">
                                  <SelectValue placeholder={entry.activity ? "Prestation" : "Choisir activité d'abord"} />
                                </SelectTrigger>
                                <SelectContent>
                                  {SERVICE_TYPES.map(s => (
                                    <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="text-sm">{entry.service_type}</span>
                            )}
                          </td>
                          {weekDates.map(date => {
                            const dateStr = date.toISOString().split('T')[0];
                            const hours = entry.hours[dateStr] || '';
                            const status = entry.statuses?.[dateStr];
                            const lastEditedBy = entry.lastEditedBy?.[dateStr];
                            const config = getStatusConfig(status, lastEditedBy);
                            const isLocked = config.locked === true; // Explicitly check for true

                            return (
                              <td key={date.toISOString()} className="border p-1">
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1">
                                    <Input
                                      type="number"
                                      step="0.5"
                                      value={hours}
                                      onChange={(e) => handleHoursChange(index, dateStr, e.target.value)}
                                      disabled={isLocked}
                                      className="h-8 text-center"
                                      placeholder="0"
                                    />
                                    {isLocked && <Lock className="h-3 w-3 text-muted-foreground" />}
                                  </div>
                                  
                                  {hours && (
                                    <div className="flex flex-col gap-1">
                                      <StatusBadge 
                                        status={status} 
                                        lastEditedBy={lastEditedBy}
                                        size="sm"
                                      />
                                      
                                      <div className="flex gap-1">
                                        {!isLocked && (
                                          <>
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={() => handleSave(entry, dateStr)}
                                              className="h-6 text-xs flex-1"
                                            >
                                              <Save className="h-3 w-3 mr-1" />
                                              Sauv.
                                            </Button>
                                            {status === 'draft' && (
                                              <Button
                                                size="sm"
                                                variant="default"
                                                onClick={() => handleSubmit(entry, dateStr)}
                                                className="h-6 text-xs flex-1"
                                              >
                                                <Send className="h-3 w-3 mr-1" />
                                                Soumettre
                                              </Button>
                                            )}
                                          </>
                                        )}
                                        {entry.entryIds[dateStr] && (
                                          <Button
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleViewDetails(entry, dateStr)}
                                            className="h-6 text-xs"
                                          >
                                            <Eye className="h-3 w-3" />
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4">
                  <Button onClick={addNewLine} variant="outline">
                    + Ajouter une ligne
                  </Button>
                </div>
                </>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Historique Tab */}
          <TabsContent value="historique" className="space-y-6 mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Mon historique de saisies</CardTitle>
                <CardDescription>
                  Toutes vos saisies avec leur statut et historique
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {myHistory.length === 0 ? (
                    <p className="text-center text-muted-foreground py-8">
                      Aucune saisie trouvée
                    </p>
                  ) : (
                    myHistory.map(entry => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between p-3 border rounded-lg hover:bg-secondary/50"
                      >
                        <div className="flex-1">
                          <div className="flex items-center gap-3">
                            <span className="font-medium">{getProjectName(entry.project_id)}</span>
                            <span className="text-muted-foreground">•</span>
                            <span className="text-sm text-muted-foreground">
                              {entry.discipline} / {entry.activity}
                            </span>
                            <span className="font-semibold">{entry.hours}h</span>
                            <StatusBadge status={entry.status} lastEditedBy={entry.last_edited_by} />
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            {formatDate(entry.date)}
                            {entry.last_edited_by && (
                              <span className="ml-2">
                                • Modifié par {getUserName(entry.last_edited_by)}
                              </span>
                            )}
                          </div>
                          {entry.rejection_reason && (
                            <div className="mt-1 text-sm text-red-600">
                              Raison du rejet: {entry.rejection_reason}
                            </div>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleViewDetails(entry, entry.date.split('T')[0])}
                        >
                          <Eye className="h-4 w-4 mr-2" />
                          Détails
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Detail Dialog */}
        <Dialog open={detailDialogOpen} onOpenChange={setDetailDialogOpen}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Détails de la saisie</DialogTitle>
              <DialogDescription>
                Historique complet et timeline des événements
              </DialogDescription>
            </DialogHeader>

            {selectedEntry && (
              <div className="space-y-6">
                {/* Entry Details */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Informations</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label>Projet</Label>
                        <p className="font-medium">{getProjectName(selectedEntry.project_id)}</p>
                      </div>
                      <div>
                        <Label>Date</Label>
                        <p className="font-medium">{formatDate(selectedEntry.date)}</p>
                      </div>
                      <div>
                        <Label>Discipline</Label>
                        <p>{selectedEntry.discipline}</p>
                      </div>
                      <div>
                        <Label>Activité</Label>
                        <p>{selectedEntry.activity}</p>
                      </div>
                      <div>
                        <Label>Heures</Label>
                        <p className="text-xl font-bold">{selectedEntry.hours}h</p>
                      </div>
                      <div>
                        <Label>Statut</Label>
                        <div className="mt-1">
                          <StatusBadge 
                            status={selectedEntry.status} 
                            lastEditedBy={selectedEntry.last_edited_by}
                          />
                        </div>
                      </div>
                    </div>

                    {selectedEntry.rejection_reason && (
                      <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 rounded">
                        <Label className="text-red-700">Raison du rejet</Label>
                        <p className="text-sm text-red-600 mt-1">{selectedEntry.rejection_reason}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Timeline */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Timeline</CardTitle>
                    <CardDescription>Historique des modifications</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {entryTimeline.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        Aucune modification enregistrée
                      </p>
                    ) : (
                      <div>
                        {entryTimeline.map((event, index) => (
                          <TimelineEvent key={index} event={event} users={users} />
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
