import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch } from '../../utils/api';
import { Users, Search, KeyRound, Trash2, Edit3, RefreshCw, X, Building2, Clock, XCircle, CheckCircle2, Shield, UserPlus, GraduationCap, School } from 'lucide-react';
import { toast } from '../../utils/toast';
import { ConfirmModal } from '../shared/ConfirmModal';

interface UserRecord {
  id: number;
  userId: string;
  email: string;
  name: string;
  firstName?: string;
  lastName?: string;
  role: string;
  classroomId?: string | null;
  parentAccessToken?: string | null;
  verificationStatus?: 'pending' | 'approved' | 'rejected';
  schoolName?: string | null;
  schoolIdNumber?: string | null;
  rejectionReason?: string | null;
  createdAt?: string | null;
}

const ROLE_BADGES: Record<string, { bg: string; text: string; label: string }> = {
  teacher: { bg: 'bg-[#11428E]/10 border-[#11428E]/30', text: 'text-[#11428E]', label: 'Teacher' },
  parent: { bg: 'bg-emerald-500/10 border-emerald-500/30', text: 'text-emerald-600', label: 'Parent' },
  student: { bg: 'bg-amber-500/10 border-amber-500/30', text: 'text-amber-600', label: 'Student' },
  admin: { bg: 'bg-rose-500/10 border-rose-500/30', text: 'text-rose-600', label: 'Admin' },
  developer: { bg: 'bg-purple-500/10 border-purple-500/30', text: 'text-purple-600', label: 'Developer' },
  'lesson-builder': { bg: 'bg-indigo-500/10 border-indigo-500/30', text: 'text-indigo-600', label: 'Lesson Builder' },
};

export function AdminUserDirectory() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedRole, setSelectedRole] = useState('all');

  // Role Edit Modal
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [newRole, setNewRole] = useState('teacher');
  const [updatingRole, setUpdatingRole] = useState(false);

  // Password Reset Modal
  const [resettingUser, setResettingUser] = useState<UserRecord | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [submittingReset, setSubmittingReset] = useState(false);

  // Delete User Confirmation Modal
  const [deletingUser, setDeletingUser] = useState<UserRecord | null>(null);
  const [submittingDelete, setSubmittingDelete] = useState(false);

  // Create User Modal & Association State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createRole, setCreateRole] = useState<'teacher' | 'student' | 'parent'>('student');
  const [createForm, setCreateForm] = useState({
    name: '',
    firstName: '',
    lastName: '',
    middleName: '',
    email: '',
    password: 'Guro2026!',
    lrn: '',
    gender: 'Male',
    classroomId: '',
    schoolName: 'Zamboanga Central School',
    schoolIdNumber: '199006',
    linkedStudentId: '',
  });
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [availableClassrooms, setAvailableClassrooms] = useState<any[]>([]);

  const fetchClassrooms = async () => {
    try {
      const res = await apiFetch('/api/admin/classrooms');
      if (res.ok) {
        const data = await res.json();
        const list = data.classrooms || [];
        setAvailableClassrooms(list);
        if (list.length > 0 && !createForm.classroomId) {
          setCreateForm(prev => ({ ...prev, classroomId: list[0].classroomId }));
        }
      }
    } catch {
      // ignore
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCreate(true);
    try {
      const payload: any = {
        role: createRole,
        password: createForm.password || 'Guro2026!',
      };

      if (createRole === 'student') {
        const fullName = createForm.name.trim() || `${createForm.firstName.trim()} ${createForm.lastName.trim()}`.trim();
        if (!fullName) {
          toast.error('Student name is required.');
          setSubmittingCreate(false);
          return;
        }
        payload.name = fullName;
        payload.first_name = createForm.firstName.trim();
        payload.last_name = createForm.lastName.trim();
        payload.middle_name = createForm.middleName.trim();
        payload.lrn = createForm.lrn.trim();
        payload.gender = createForm.gender;
        payload.classroom_id = createForm.classroomId;
        payload.email = createForm.email.trim();
      } else if (createRole === 'teacher') {
        if (!createForm.name.trim() || !createForm.email.trim()) {
          toast.error('Teacher name and email are required.');
          setSubmittingCreate(false);
          return;
        }
        payload.name = createForm.name.trim();
        payload.email = createForm.email.trim();
        payload.school_name = createForm.schoolName.trim();
        payload.school_id_number = createForm.schoolIdNumber.trim();
      } else if (createRole === 'parent') {
        if (!createForm.name.trim() || !createForm.email.trim()) {
          toast.error('Parent name and email/contact are required.');
          setSubmittingCreate(false);
          return;
        }
        payload.name = createForm.name.trim();
        payload.email = createForm.email.trim();
        payload.linked_student_id = createForm.linkedStudentId.trim();
      }

      const res = await apiFetch('/api/admin/users/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || 'User account successfully created!');
        setShowCreateModal(false);
        setCreateForm({
          name: '',
          firstName: '',
          lastName: '',
          middleName: '',
          email: '',
          password: 'Guro2026!',
          lrn: '',
          gender: 'Male',
          classroomId: availableClassrooms[0]?.classroomId || '',
          schoolName: 'Zamboanga Central School',
          schoolIdNumber: '199006',
          linkedStudentId: '',
        });
        fetchUsers();
      } else {
        toast.error(data.error || 'Failed to create user account.');
      }
    } catch {
      toast.error('Network error creating user.');
    } finally {
      setSubmittingCreate(false);
    }
  };

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams();
      if (search.trim()) q.set('search', search.trim());
      if (selectedRole !== 'all') q.set('role', selectedRole);

      const res = await apiFetch(`/api/admin/users?${q.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      } else {
        toast.error('Failed to load user accounts.');
      }
    } catch (e) {
      toast.error('Network error loading users.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [selectedRole]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchUsers();
  };

  const handleUpdateRole = async () => {
    if (!editingUser) return;
    setUpdatingRole(true);
    try {
      const res = await apiFetch(`/api/admin/users/${editingUser.id}/update-role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: newRole }),
      });
      if (res.ok) {
        toast.success(`User role updated to ${newRole}.`);
        setEditingUser(null);
        fetchUsers();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to update role.');
      }
    } catch (e) {
      toast.error('Error updating user role.');
    } finally {
      setUpdatingRole(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resettingUser || !/^(?=.*[a-zA-Z])(?=.*\d)(?=.*[\W_]).{8,}$/.test(newPassword)) {
      toast.error('Password must be at least 8 characters and contain letters, numbers, and at least one special symbol.');
      return;
    }
    setSubmittingReset(true);
    try {
      const res = await apiFetch(`/api/admin/users/${resettingUser.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword }),
      });
      if (res.ok) {
        toast.success(`Password reset for ${resettingUser.name}.`);
        setResettingUser(null);
        setNewPassword('');
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to reset password.');
      }
    } catch (e) {
      toast.error('Error resetting password.');
    } finally {
      setSubmittingReset(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!deletingUser) return;
    setSubmittingDelete(true);
    try {
      const res = await apiFetch(`/api/admin/users/${deletingUser.id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        toast.success(`User ${deletingUser.name} deleted.`);
        setDeletingUser(null);
        fetchUsers();
      } else {
        const err = await res.json();
        toast.error(err.error || 'Failed to delete user.');
      }
    } catch (e) {
      toast.error('Error deleting user.');
    } finally {
      setSubmittingDelete(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* ── Filters and Search ── */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-[var(--bg-card)] border border-[var(--border-color)] rounded-[20px] p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'teacher', label: 'Teacher' },
            { id: 'parent', label: 'Parent' },
            { id: 'student', label: 'Student' },
            { id: 'admin', label: 'Admin / Developer' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSelectedRole(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                selectedRole === tab.id
                  ? 'bg-[#11428E] text-white shadow-sm'
                  : 'bg-[var(--bg-main)] text-[var(--text-muted)] border border-[var(--border-color)] hover:border-[#11428E]/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, email, ID…"
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-[var(--text-main)] focus:outline-none focus:border-[#11428E]"
            />
          </div>
          <button type="submit" className="btn btn-primary text-xs px-3 py-1.5 font-bold cursor-pointer">
            Search
          </button>
          <button 
            type="button" 
            onClick={() => { setSearch(''); fetchUsers(); }}
            className="btn btn-secondary text-xs px-2.5 py-1.5 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => {
              setShowCreateModal(true);
              fetchClassrooms();
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-sm transition-all whitespace-nowrap ml-1"
          >
            <UserPlus size={14} />
            <span>Create User</span>
          </button>
        </form>
      </div>

      {/* ── User Table ── */}
      <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-[20px] overflow-hidden shadow-sm">
        {loading ? (
          <div className="flex flex-col items-center justify-center p-12 gap-2 text-[var(--text-muted)]">
            <RefreshCw className="size-6 animate-spin text-[#11428E]" />
            <span className="text-xs font-bold">Loading accounts…</span>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 gap-2 text-center text-[var(--text-muted)]">
            <Users className="size-8 opacity-40" />
            <p className="text-sm font-bold text-[var(--text-main)]">No users found</p>
            <p className="text-xs">Try adjusting your search filter or role selector.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-color)] bg-[var(--bg-main)]/60 text-[var(--text-muted)] font-extrabold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Identifier / Code</th>
                  <th className="py-3 px-4">Associated Room</th>
                  <th className="py-3 px-4">Registered</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {users.map(u => {
                  const badge = ROLE_BADGES[u.role] || { bg: 'bg-gray-500/10 border-gray-500/30', text: 'text-gray-500', label: u.role };
                  return (
                    <tr key={u.id} className="hover:bg-[var(--bg-main)]/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[var(--bg-main)] border border-[var(--border-color)] flex items-center justify-center font-bold text-xs text-[var(--text-main)]">
                            {u.name ? u.name.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div className="flex flex-col">
                            <span className="font-extrabold text-[var(--text-main)] text-xs">{u.name || 'Anonymous User'}</span>
                            <span className="text-[11px] text-[var(--text-muted)]">{u.email}</span>
                            {u.schoolName && (
                              <span className="text-[10px] text-[var(--text-dark)] font-medium inline-flex items-center gap-1">
                                <Building2 size={10} className="shrink-0 text-[var(--text-muted)]" />
                                {u.schoolName}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col gap-1 items-start">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badge.bg} ${badge.text}`}>
                            {badge.label}
                          </span>
                          {u.role === 'teacher' && (
                            u.verificationStatus === 'pending' ? (
                              <span className="text-[9px] font-extrabold text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20 inline-flex items-center gap-1">
                                <Clock size={10} className="shrink-0" />
                                Pending
                              </span>
                            ) : u.verificationStatus === 'rejected' ? (
                              <span className="text-[9px] font-extrabold text-rose-600 bg-rose-500/10 px-1.5 py-0.5 rounded border border-rose-500/20 inline-flex items-center gap-1">
                                <XCircle size={10} className="shrink-0" />
                                Rejected
                              </span>
                            ) : (
                              <span className="text-[9px] font-extrabold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 inline-flex items-center gap-1">
                                <CheckCircle2 size={10} className="shrink-0" />
                                Verified
                              </span>
                            )
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-[var(--text-muted)]">
                        {u.userId}
                        {u.parentAccessToken && (
                          <div className="text-[10px] text-emerald-600 font-bold">Code: {u.parentAccessToken}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-[var(--text-main)]">
                        {u.classroomId ? (
                          <span className="bg-[#11428E]/10 text-[#11428E] px-2 py-0.5 rounded-md font-bold">
                            {u.classroomId}
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)] italic">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-[var(--text-muted)]">
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => { setEditingUser(u); setNewRole(u.role); }}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[#11428E] hover:bg-[#11428E]/10 transition-all cursor-pointer"
                            title="Change Role"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            onClick={() => { setResettingUser(u); setNewPassword(''); }}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-amber-600 hover:bg-amber-500/10 transition-all cursor-pointer"
                            title="Reset Password"
                          >
                            <KeyRound size={14} />
                          </button>
                          <button
                            onClick={() => setDeletingUser(u)}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-600 hover:bg-rose-500/10 transition-all cursor-pointer"
                            title="Delete Account"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Role Update Modal ── */}
      {editingUser && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setEditingUser(null)}>
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-6 max-w-sm w-full shadow-2xl flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#11428E] dark:text-blue-400">
                <Shield size={18} />
                <h4 className="font-extrabold text-base text-[var(--text-main)] m-0">Change User Role</h4>
              </div>
              <button
                onClick={() => setEditingUser(null)}
                className="p-1 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-main)] cursor-pointer transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] m-0 leading-relaxed">
              Modify access permissions for <strong className="text-[var(--text-main)]">{editingUser.name}</strong> ({editingUser.email}):
            </p>
            <select
              value={newRole}
              onChange={e => setNewRole(e.target.value)}
              className="w-full p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-bold focus:outline-none focus:border-[#11428E] focus:ring-1 focus:ring-[#11428E]"
            >
              <option value="teacher">Teacher</option>
              <option value="parent">Parent</option>
              <option value="student">Student</option>
              <option value="admin">Administrator</option>
              <option value="developer">Developer</option>
              <option value="lesson-builder">Lesson Builder</option>
            </select>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="btn btn-secondary text-xs px-3.5 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleUpdateRole}
                disabled={updatingRole}
                className="btn btn-primary text-xs px-4 py-2 font-bold cursor-pointer disabled:opacity-50"
              >
                {updatingRole ? 'Updating…' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Password Reset Modal ── */}
      {resettingUser && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setResettingUser(null)}>
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-6 max-w-sm w-full shadow-2xl flex flex-col gap-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-amber-500">
                <KeyRound size={18} />
                <h4 className="font-extrabold text-base text-[var(--text-main)] m-0">Reset Password</h4>
              </div>
              <button
                onClick={() => setResettingUser(null)}
                className="p-1 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-main)] cursor-pointer transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <p className="text-xs text-[var(--text-muted)] m-0 leading-relaxed">
              Set a new password for <strong className="text-[var(--text-main)]">{resettingUser.name}</strong>:
            </p>
            <input
              type="text"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full p-3 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-mono focus:outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResettingUser(null)}
                className="btn btn-secondary text-xs px-3.5 py-2 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetPassword}
                disabled={submittingReset || newPassword.length < 6}
                className="btn bg-amber-500 text-white hover:bg-amber-600 text-xs px-4 py-2 font-bold rounded-xl cursor-pointer disabled:opacity-50 transition-colors"
              >
                {submittingReset ? 'Resetting…' : 'Apply Password'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── Create User Modal ── */}
      {showCreateModal && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-md flex items-center justify-center p-4" onClick={() => setShowCreateModal(false)}>
          <div className="bg-[var(--bg-card)] border border-[var(--border-color)] rounded-3xl p-6 max-w-lg w-full shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border-color)]">
              <div className="flex items-center gap-2 text-emerald-600">
                <UserPlus size={20} />
                <h4 className="font-extrabold text-lg text-[var(--text-main)] m-0">Create New Account</h4>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--bg-main)] cursor-pointer transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Role Switcher Tabs */}
            <div className="grid grid-cols-3 gap-2 bg-[var(--bg-main)] p-1.5 rounded-2xl border border-[var(--border-color)]">
              <button
                type="button"
                onClick={() => setCreateRole('student')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  createRole === 'student'
                    ? 'bg-amber-500 text-white shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <GraduationCap size={15} />
                <span>Student</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateRole('teacher')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  createRole === 'teacher'
                    ? 'bg-[#11428E] text-white shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <School size={15} />
                <span>Teacher</span>
              </button>
              <button
                type="button"
                onClick={() => setCreateRole('parent')}
                className={`flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  createRole === 'parent'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-main)]'
                }`}
              >
                <Users size={15} />
                <span>Parent</span>
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
              {/* Common / Student Form Fields */}
              {createRole === 'student' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">First Name *</label>
                      <input
                        type="text"
                        required
                        value={createForm.firstName}
                        onChange={e => setCreateForm({ ...createForm, firstName: e.target.value })}
                        placeholder="e.g. Albvin"
                        className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Last Name *</label>
                      <input
                        type="text"
                        required
                        value={createForm.lastName}
                        onChange={e => setCreateForm({ ...createForm, lastName: e.target.value })}
                        placeholder="e.g. Amsid"
                        className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Middle Name</label>
                      <input
                        type="text"
                        value={createForm.middleName}
                        onChange={e => setCreateForm({ ...createForm, middleName: e.target.value })}
                        placeholder="e.g. Martinez"
                        className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-amber-500"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Gender</label>
                      <select
                        value={createForm.gender}
                        onChange={e => setCreateForm({ ...createForm, gender: e.target.value })}
                        className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-amber-500"
                      >
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">12-Digit DepEd LRN</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={createForm.lrn}
                      onChange={e => setCreateForm({ ...createForm, lrn: e.target.value.replace(/\D/g, '') })}
                      placeholder="e.g. 126207190184"
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                    <span className="text-[10px] text-[var(--text-muted)]">Students can log in with this 12-digit number directly.</span>
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Enrolled Classroom / Room *</label>
                    <select
                      value={createForm.classroomId}
                      onChange={e => setCreateForm({ ...createForm, classroomId: e.target.value })}
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-amber-500"
                    >
                      <option value="">-- Select Classroom --</option>
                      {availableClassrooms.map(c => (
                        <option key={c.id || c.classroomId} value={c.classroomId}>
                          {c.sectionName || c.classroomId} — {c.teacherName} (Grade {c.gradeLevel})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              {/* Teacher Form Fields */}
              {createRole === 'teacher' && (
                <>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Teacher Full Name *</label>
                    <input
                      type="text"
                      required
                      value={createForm.name}
                      onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                      placeholder="e.g. Meyer Marlene Acosta"
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-[#11428E]"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Teacher Email *</label>
                    <input
                      type="email"
                      required
                      value={createForm.email}
                      onChange={e => setCreateForm({ ...createForm, email: e.target.value })}
                      placeholder="e.g. marlene.acosta@guro.app"
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-[#11428E]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">School Name</label>
                      <input
                        type="text"
                        value={createForm.schoolName}
                        onChange={e => setCreateForm({ ...createForm, schoolName: e.target.value })}
                        placeholder="e.g. Zamboanga Central School"
                        className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-[#11428E]"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">School ID</label>
                      <input
                        type="text"
                        value={createForm.schoolIdNumber}
                        onChange={e => setCreateForm({ ...createForm, schoolIdNumber: e.target.value })}
                        placeholder="e.g. 199006"
                        className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-[#11428E]"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Parent Form Fields */}
              {createRole === 'parent' && (
                <>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Parent Full Name *</label>
                    <input
                      type="text"
                      required
                      value={createForm.name}
                      onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                      placeholder="e.g. Almer Amsid"
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Parent Email / Contact *</label>
                    <input
                      type="text"
                      required
                      value={createForm.email}
                      onChange={e => setCreateForm({ ...createForm, email: e.target.value })}
                      placeholder="e.g. parent.amsid@guro.app"
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-semibold focus:outline-none focus:border-emerald-600"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Link to Child / Student (LRN or Student ID)</label>
                    <input
                      type="text"
                      value={createForm.linkedStudentId}
                      onChange={e => setCreateForm({ ...createForm, linkedStudentId: e.target.value })}
                      placeholder="e.g. 126207190184 or LRN-126207190184"
                      className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-mono font-bold focus:outline-none focus:border-emerald-600"
                    />
                    <span className="text-[10px] text-[var(--text-muted)]">Automatically links this parent account to their child for consultation chat and telemetry.</span>
                  </div>
                </>
              )}

              {/* Initial Password */}
              <div className="flex flex-col gap-1 pt-1">
                <label className="text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider">Initial Password *</label>
                <input
                  type="text"
                  required
                  value={createForm.password}
                  onChange={e => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="Password"
                  className="p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-color)] text-xs text-[var(--text-main)] font-mono font-bold focus:outline-none focus:border-[#11428E]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[var(--border-color)]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn btn-secondary text-xs px-4 py-2 font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCreate}
                  className="btn bg-emerald-600 text-white hover:bg-emerald-700 text-xs px-5 py-2 font-bold rounded-xl cursor-pointer disabled:opacity-50 transition-colors shadow-sm"
                >
                  {submittingCreate ? 'Creating Account…' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* ── Delete Confirmation Modal ── */}
      <ConfirmModal
        isOpen={!!deletingUser}
        title="Delete User Account?"
        description={
          deletingUser
            ? `Are you sure you want to permanently delete the account for "${deletingUser.name}" (${deletingUser.email})? This action cannot be undone.`
            : ''
        }
        confirmText="Delete Account"
        cancelText="Cancel"
        variant="danger"
        isLoading={submittingDelete}
        requireVerificationPhrase="DELETE"
        safetyCountdownSeconds={3}
        onClose={() => setDeletingUser(null)}
        onConfirm={handleDeleteUser}
      />
    </div>
  );
}
