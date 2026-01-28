import React, { useState, useEffect } from 'react';
import { DashboardLayout } from '../components/layout/DashboardLayout';
import axios from '../lib/axios';
import { useAuth } from '../contexts/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Textarea } from '../components/ui/textarea';
import { toast } from 'sonner';
import { 
  CheckSquare, 
  X, 
  Edit, 
  Trash2, 
  ChevronRight, 
  ChevronDown, 
  Clock, 
  User, 
  Calendar,
  History,
  FileText,
  Filter,
  Download
} from 'lucide-react';
import { DISCIPLINES, ACTIVITIES, SERVICE_TYPES, formatDate } from '../lib/utils';

export default function ValidationPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState([]);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('validation');
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [expandedGroups, setExpandedGroups] = useState({});
  
  // Filters
  const [filters, setFilters] = useState({
    user_id: '',
    project_id: '',
    discipline: '',
    status: 'submitted'
  });

  // History filters
  const [historyFilters, setHistoryFilters] = useState({
    user_id: '',
    project_id: '',
    discipline: '',
    performed_by: '',
    start_date: '',
    end_date: ''
  });

  // Edit form
  const [editForm, setEditForm] = useState({
    hours: '',
    project_id: '',
    discipline: '',
    activity: '',
    service_type: '',
    date: '',
    admin_reason: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    if (activeTab === 'history') {
      fetchAuditLog();
    }
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [entriesRes, usersRes, projectsRes] = await Promise.all([
        axios.get('/time-entries', { params: filters }),
        axios.get('/users'),
        axios.get('/projects')
      ]);
      
      setEntries(entriesRes.data);
      setUsers(usersRes.data);
      setProjects(projectsRes.data);
    } catch (error) {
      console.error('Failed to fetch validation data', error);
      toast.error('Erreur lors du chargement des données');
    } finally {
      setLoading(false);
    }
  };

  const fetchAuditLog = async () => {
    try {
      const params = {
        entity_type: 'time_entry',
        limit: 500
      };
      
      const response = await axios.get('/audit-log', { params });
      setAuditLog(response.data);
    } catch (error) {
      console.error('Failed to fetch audit log', error);
      toast.error('Erreur lors du chargement de l\'historique');
    }
  };

  const handleValidate = async (entryIds) => {
    try {
      await axios.post('/time-entries/validate', {
        time_entry_ids: Array.isArray(entryIds) ? entryIds : [entryIds],
        action: 'validate'
      });
      
      toast.success(`${Array.isArray(entryIds) ? entryIds.length : 1} saisie(s) validée(s)`);
      fetchData();
    } catch (error) {
      console.error('Failed to validate entries', error);
      toast.error('Erreur lors de la validation');
    }
  };

  const handleReject = async (entryIds, reason = '') => {
    if (!reason) {
      reason = prompt('Raison du rejet (sera visible par l\'employé):');
      if (!reason) return;
    }

    try {
      await axios.post('/time-entries/validate', {
        time_entry_ids: Array.isArray(entryIds) ? entryIds : [entryIds],
        action: 'reject',
        rejection_reason: reason
      });
      
      toast.success(`${Array.isArray(entryIds) ? entryIds.length : 1} saisie(s) rejetée(s)`);
      fetchData();
    } catch (error) {
      console.error('Failed to reject entries', error);
      toast.error('Erreur lors du rejet');
    }
  };

  const handleEditClick = (entry) => {
    setEditingEntry(entry);
    setEditForm({
      hours: entry.hours.toString(),
      project_id: entry.project_id,
      discipline: entry.discipline,
      activity: entry.activity,
      service_type: entry.service_type,
      date: entry.date.split('T')[0],
      admin_reason: ''
    });
    setEditDialogOpen(true);
  };

  const handleEditSubmit = async () => {
    if (!editForm.admin_reason) {
      toast.error('Veuillez indiquer la raison de la modification');
      return;
    }

    try {
      await axios.put(`/time-entries/${editingEntry.id}/admin-edit`, editForm);
      toast.success('Saisie modifiée avec succès');
      setEditDialogOpen(false);
      setEditingEntry(null);
      fetchData();
    } catch (error) {
      console.error('Failed to edit entry', error);
      toast.error('Erreur lors de la modification');
    }
  };

  const handleDelete = async (entryId) => {
    const reason = prompt('Raison de la suppression (obligatoire):');
    if (!reason) return;

    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cette saisie ?')) {
      return;
    }

    try {
      await axios.delete(`/time-entries/${entryId}/admin-delete?reason=${encodeURIComponent(reason)}`);
      toast.success('Saisie supprimée');
      fetchData();
    } catch (error) {
      console.error('Failed to delete entry', error);
      toast.error('Erreur lors de la suppression');
    }
  };

  const getUserName = (userId) => {
    const user = users.find(u => u.id === userId);
    return user ? `${user.first_name} ${user.last_name}` : userId;
  };

  const getProjectName = (projectId) => {
    const project = projects.find(p => p.id === projectId);
    return project ? project.name : projectId;
  };

  const groupEntriesByDiscipline = () => {
    const grouped = {};
    
    entries.forEach(entry => {
      if (!grouped[entry.discipline]) {
        grouped[entry.discipline] = {};
      }
      
      if (!grouped[entry.discipline][entry.activity]) {
        grouped[entry.discipline][entry.activity] = {};
      }
      
      const dateKey = entry.date.split('T')[0];
      if (!grouped[entry.discipline][entry.activity][dateKey]) {
        grouped[entry.discipline][entry.activity][dateKey] = [];
      }
      
      grouped[entry.discipline][entry.activity][dateKey].push(entry);
    });
    
    return grouped;
  };

  const toggleGroup = (groupKey) => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupKey]: !prev[groupKey]
    }));
  };

  const getStatusBadge = (status) => {
    const variants = {
      draft: { variant: 'secondary', label: 'Brouillon' },
      submitted: { variant: 'default', label: 'Soumis' },
      validated: { variant: 'outline', label: 'Validé', className: 'border-green-500 text-green-700' },
      rejected: { variant: 'destructive', label: 'Rejeté' }
    };
    
    const config = variants[status] || variants.draft;
    return <Badge variant={config.variant} className={config.className}>{config.label}</Badge>;
  };

  const filteredAuditLog = auditLog.filter(log => {
    if (historyFilters.user_id) {
      const entry = log.old_values || log.deleted_data || {};
      if (entry.user_id !== historyFilters.user_id) return false;
    }
    if (historyFilters.project_id) {
      const entry = log.old_values || log.deleted_data || {};
      if (entry.project_id !== historyFilters.project_id) return false;
    }
    if (historyFilters.discipline) {
      const entry = log.old_values || log.deleted_data || {};
      if (entry.discipline !== historyFilters.discipline) return false;
    }
    if (historyFilters.performed_by && log.performed_by !== historyFilters.performed_by) {
      return false;
    }
    if (historyFilters.start_date) {
      const logDate = log.performed_at.split('T')[0];
      if (logDate < historyFilters.start_date) return false;
    }
    if (historyFilters.end_date) {
      const logDate = log.performed_at.split('T')[0];
      if (logDate > historyFilters.end_date) return false;
    }
    return true;
  });

  const exportHistory = () => {
    // Simple CSV export
    const headers = ['Date/Heure', 'Action', 'Utilisateur', 'Projet', 'Discipline', 'Heures', 'Modifié par'];
    const rows = filteredAuditLog.map(log => {
      const entry = log.old_values || log.deleted_data || {};
      return [
        new Date(log.performed_at).toLocaleString('fr-FR'),
        log.action === 'admin_edit' ? 'Modification' : 'Suppression',
        getUserName(entry.user_id || ''),
        getProjectName(entry.project_id || ''),
        entry.discipline || '',
        entry.hours || '',
        getUserName(log.performed_by)
      ].join(',');
    });
    
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `historique_validations_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    toast.success('Export téléchargé');
  };

  const groupedEntries = groupEntriesByDiscipline();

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
          <h1 className="text-4xl font-heading font-bold tracking-tight mb-2">Validation des temps</h1>
          <p className="text-muted-foreground">
            Validez ou rejetez les saisies de temps de votre équipe
          </p>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="validation">
              <CheckSquare className="mr-2 h-4 w-4" />
              Validation ({entries.length})
            </TabsTrigger>
            <TabsTrigger value="history">
              <History className="mr-2 h-4 w-4" />
              Historique
            </TabsTrigger>
          </TabsList>

          {/* Validation Tab */}
          <TabsContent value="validation" className="space-y-6 mt-6">
            {/* Filters */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Filter className="h-4 w-4" />
                  Filtres
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                  <div>
                    <Label>Utilisateur</Label>
                    <Select
                      value={filters.user_id || 'all'}
                      onValueChange={(val) => {
                        setFilters({ ...filters, user_id: val === 'all' ? '' : val });
                        setTimeout(fetchData, 100);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Tous" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous les utilisateurs</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.first_name} {u.last_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Projet</Label>
                    <Select
                      value={filters.project_id || 'all'}
                      onValueChange={(val) => {
                        setFilters({ ...filters, project_id: val === 'all' ? '' : val });
                        setTimeout(fetchData, 100);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Tous" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous les projets</SelectItem>
                        {projects.map(p => (
                          <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Discipline</Label>
                    <Select
                      value={filters.discipline || 'all'}
                      onValueChange={(val) => {
                        setFilters({ ...filters, discipline: val === 'all' ? '' : val });
                        setTimeout(fetchData, 100);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Toutes" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Toutes les disciplines</SelectItem>
                        {DISCIPLINES.map(d => (
                          <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Statut</Label>
                    <Select
                      value={filters.status || 'all'}
                      onValueChange={(val) => {
                        setFilters({ ...filters, status: val === 'all' ? '' : val });
                        setTimeout(fetchData, 100);
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Tous" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous les statuts</SelectItem>
                        <SelectItem value="submitted">Soumis</SelectItem>
                        <SelectItem value="validated">Validés</SelectItem>
                        <SelectItem value="rejected">Rejetés</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Grouped Entries */}
            <Card>
              <CardHeader>
                <CardTitle>Saisies regroupées</CardTitle>
                <CardDescription>
                  Organisation par Discipline → Activité → Jour
                </CardDescription>
              </CardHeader>
              <CardContent>
                {Object.keys(groupedEntries).length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Aucune saisie à valider
                  </p>
                ) : (
                  <div className="space-y-4">
                    {Object.entries(groupedEntries).map(([discipline, activities]) => (
                      <div key={discipline} className="border rounded-lg">
                        {/* Discipline Level */}
                        <div
                          className="flex items-center justify-between p-4 bg-secondary cursor-pointer hover:bg-secondary/80"
                          onClick={() => toggleGroup(discipline)}
                        >
                          <div className="flex items-center gap-2">
                            {expandedGroups[discipline] ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                            <span className="font-semibold">{discipline}</span>
                            <Badge variant="outline">
                              {Object.values(activities).reduce((sum, dates) => 
                                sum + Object.values(dates).reduce((s, entries) => s + entries.length, 0), 0
                              )} saisie(s)
                            </Badge>
                          </div>
                        </div>

                        {expandedGroups[discipline] && (
                          <div className="p-4 space-y-3">
                            {Object.entries(activities).map(([activity, dates]) => (
                              <div key={activity} className="border-l-2 border-accent pl-4">
                                {/* Activity Level */}
                                <div
                                  className="flex items-center gap-2 mb-2 cursor-pointer"
                                  onClick={() => toggleGroup(`${discipline}-${activity}`)}
                                >
                                  {expandedGroups[`${discipline}-${activity}`] ? (
                                    <ChevronDown className="h-3 w-3" />
                                  ) : (
                                    <ChevronRight className="h-3 w-3" />
                                  )}
                                  <span className="font-medium text-sm">{activity}</span>
                                  <Badge variant="secondary" className="text-xs">
                                    {Object.values(dates).reduce((sum, entries) => sum + entries.length, 0)} saisie(s)
                                  </Badge>
                                </div>

                                {expandedGroups[`${discipline}-${activity}`] && (
                                  <div className="space-y-2 ml-4">
                                    {Object.entries(dates).map(([date, dateEntries]) => (
                                      <div key={date} className="border rounded p-3 bg-background">
                                        {/* Date Level */}
                                        <div className="flex items-center justify-between mb-3">
                                          <div className="flex items-center gap-2">
                                            <Calendar className="h-4 w-4 text-muted-foreground" />
                                            <span className="text-sm font-medium">{formatDate(date)}</span>
                                            <Badge>{dateEntries.length} personne(s)</Badge>
                                          </div>
                                          
                                          <div className="flex gap-2">
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={() => handleValidate(dateEntries.map(e => e.id))}
                                              className="text-green-600 hover:bg-green-50"
                                            >
                                              <CheckSquare className="h-3 w-3 mr-1" />
                                              Tout valider
                                            </Button>
                                            <Button
                                              size="sm"
                                              variant="outline"
                                              onClick={() => handleReject(dateEntries.map(e => e.id))}
                                              className="text-red-600 hover:bg-red-50"
                                            >
                                              <X className="h-3 w-3 mr-1" />
                                              Tout rejeter
                                            </Button>
                                          </div>
                                        </div>

                                        {/* Individual Entries */}
                                        <div className="space-y-2">
                                          {dateEntries.map(entry => (
                                            <div
                                              key={entry.id}
                                              className="flex items-center justify-between p-2 border rounded hover:bg-secondary/50"
                                            >
                                              <div className="flex items-center gap-3 flex-1">
                                                <User className="h-4 w-4 text-muted-foreground" />
                                                <div className="flex-1">
                                                  <div className="font-medium text-sm">
                                                    {getUserName(entry.user_id)}
                                                  </div>
                                                  <div className="text-xs text-muted-foreground">
                                                    {getProjectName(entry.project_id)} • {entry.service_type}
                                                  </div>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                  <Clock className="h-4 w-4 text-muted-foreground" />
                                                  <span className="font-semibold">{entry.hours}h</span>
                                                </div>
                                                {getStatusBadge(entry.status)}
                                              </div>

                                              <div className="flex gap-1 ml-4">
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  onClick={() => handleValidate(entry.id)}
                                                  disabled={entry.status === 'validated'}
                                                >
                                                  <CheckSquare className="h-3 w-3 text-green-600" />
                                                </Button>
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  onClick={() => handleReject(entry.id)}
                                                  disabled={entry.status === 'rejected'}
                                                >
                                                  <X className="h-3 w-3 text-red-600" />
                                                </Button>
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  onClick={() => handleEditClick(entry)}
                                                >
                                                  <Edit className="h-3 w-3" />
                                                </Button>
                                                <Button
                                                  size="sm"
                                                  variant="ghost"
                                                  onClick={() => handleDelete(entry.id)}
                                                >
                                                  <Trash2 className="h-3 w-3 text-red-600" />
                                                </Button>
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* History Tab */}
          <TabsContent value="history" className="space-y-6 mt-6">
            {/* History Filters */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Filter className="h-4 w-4" />
                    Filtres de l'historique
                  </CardTitle>
                  <Button onClick={exportHistory} variant="outline" size="sm">
                    <Download className="h-4 w-4 mr-2" />
                    Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label>Utilisateur concerné</Label>
                    <Select
                      value={historyFilters.user_id || 'all'}
                      onValueChange={(val) => setHistoryFilters({ ...historyFilters, user_id: val === 'all' ? '' : val })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Tous" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous</SelectItem>
                        {users.map(u => (
                          <SelectItem key={u.id} value={u.id}>{u.first_name} {u.last_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Modifié par</Label>
                    <Select
                      value={historyFilters.performed_by || 'all'}
                      onValueChange={(val) => setHistoryFilters({ ...historyFilters, performed_by: val === 'all' ? '' : val })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Tous" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous</SelectItem>
                        {users.filter(u => ['super_admin', 'admin', 'manager'].includes(u.role)).map(u => (
                          <SelectItem key={u.id} value={u.id}>{u.first_name} {u.last_name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Projet</Label>
                    <Select
                      value={historyFilters.project_id || 'all'}
                      onValueChange={(val) => setHistoryFilters({ ...historyFilters, project_id: val === 'all' ? '' : val })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Tous" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Tous</SelectItem>
                        {projects.map(p => (
                          <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>Date début</Label>
                    <Input
                      type="date"
                      value={historyFilters.start_date}
                      onChange={(e) => setHistoryFilters({ ...historyFilters, start_date: e.target.value })}
                    />
                  </div>

                  <div>
                    <Label>Date fin</Label>
                    <Input
                      type="date"
                      value={historyFilters.end_date}
                      onChange={(e) => setHistoryFilters({ ...historyFilters, end_date: e.target.value })}
                    />
                  </div>

                  <div>
                    <Label>Discipline</Label>
                    <Select
                      value={historyFilters.discipline || 'all'}
                      onValueChange={(val) => setHistoryFilters({ ...historyFilters, discipline: val === 'all' ? '' : val })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Toutes" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Toutes</SelectItem>
                        {DISCIPLINES.map(d => (
                          <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* History Table */}
            <Card>
              <CardHeader>
                <CardTitle>Historique des modifications</CardTitle>
                <CardDescription>
                  {filteredAuditLog.length} enregistrement(s)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="border-b">
                      <tr className="text-left text-sm text-muted-foreground">
                        <th className="p-2">Date/Heure</th>
                        <th className="p-2">Action</th>
                        <th className="p-2">Utilisateur</th>
                        <th className="p-2">Projet</th>
                        <th className="p-2">Discipline</th>
                        <th className="p-2">Heures</th>
                        <th className="p-2">Modifié par</th>
                        <th className="p-2">Raison</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAuditLog.length === 0 ? (
                        <tr>
                          <td colSpan="8" className="text-center py-8 text-muted-foreground">
                            Aucun historique disponible
                          </td>
                        </tr>
                      ) : (
                        filteredAuditLog.map((log) => {
                          const entry = log.old_values || log.deleted_data || {};
                          const newValues = log.new_values || {};
                          
                          return (
                            <tr key={log.id} className="border-b hover:bg-secondary/50">
                              <td className="p-2 text-sm">
                                {new Date(log.performed_at).toLocaleString('fr-FR')}
                              </td>
                              <td className="p-2">
                                <Badge variant={log.action === 'admin_delete' ? 'destructive' : 'secondary'}>
                                  {log.action === 'admin_edit' ? 'Modification' : 'Suppression'}
                                </Badge>
                              </td>
                              <td className="p-2 text-sm">
                                {getUserName(entry.user_id || '')}
                              </td>
                              <td className="p-2 text-sm">
                                {getProjectName(entry.project_id || '')}
                              </td>
                              <td className="p-2 text-sm">{entry.discipline || '-'}</td>
                              <td className="p-2 text-sm">
                                {log.action === 'admin_edit' && entry.hours !== newValues.hours ? (
                                  <span>
                                    <span className="line-through text-muted-foreground">{entry.hours}h</span>
                                    {' → '}
                                    <span className="font-medium">{newValues.hours}h</span>
                                  </span>
                                ) : (
                                  <span>{entry.hours}h</span>
                                )}
                              </td>
                              <td className="p-2 text-sm font-medium">
                                {getUserName(log.performed_by)}
                              </td>
                              <td className="p-2 text-sm text-muted-foreground">
                                {log.reason || '-'}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Edit Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Modifier la saisie de temps</DialogTitle>
              <DialogDescription>
                ⚠️ Cette modification sera tracée dans l'historique et visible par l'employé
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Heures *</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={editForm.hours}
                    onChange={(e) => setEditForm({ ...editForm, hours: e.target.value })}
                  />
                </div>

                <div>
                  <Label>Date *</Label>
                  <Input
                    type="date"
                    value={editForm.date}
                    onChange={(e) => setEditForm({ ...editForm, date: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <Label>Projet *</Label>
                <Select
                  value={editForm.project_id}
                  onValueChange={(val) => setEditForm({ ...editForm, project_id: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map(p => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Discipline *</Label>
                  <Select
                    value={editForm.discipline}
                    onValueChange={(val) => setEditForm({ ...editForm, discipline: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DISCIPLINES.map(d => (
                        <SelectItem key={d.value} value={d.value}>{d.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Activité *</Label>
                  <Select
                    value={editForm.activity}
                    onValueChange={(val) => setEditForm({ ...editForm, activity: val })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ACTIVITIES.map(a => (
                        <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label>Raison de la modification * (obligatoire)</Label>
                <Textarea
                  placeholder="Expliquez pourquoi vous modifiez cette saisie..."
                  value={editForm.admin_reason}
                  onChange={(e) => setEditForm({ ...editForm, admin_reason: e.target.value })}
                  rows={3}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Cette raison sera visible par l'employé et tracée dans l'historique
                </p>
              </div>
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setEditDialogOpen(false);
                  setEditingEntry(null);
                }}
              >
                Annuler
              </Button>
              <Button onClick={handleEditSubmit}>
                Enregistrer les modifications
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DashboardLayout>
  );
}
