async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data;
}

export const api = {
  login: (email, name) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, name }),
    }),

  getMe: (userId) => request(`/api/auth/me?userId=${userId}`),

  getTasks: (userId, view, sort = 'asc') =>
    request(`/api/tasks?userId=${userId}&view=${view}&sort=${sort}`),

  createTasks: (userId, dueDate, tasks) =>
    request('/api/tasks', {
      method: 'POST',
      body: JSON.stringify({ userId, dueDate, tasks }),
    }),

  toggleTask: (taskId, userId) =>
    request(`/api/tasks/${taskId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ userId }),
    }),

  addSubtask: (taskId, userId, title) =>
    request(`/api/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ userId, title }),
    }),

  toggleSubtask: (subtaskId, userId) =>
    request(`/api/subtasks/${subtaskId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ userId }),
    }),

  deleteSubtask: (subtaskId, userId) =>
    request(`/api/subtasks/${subtaskId}?userId=${userId}`, {
      method: 'DELETE',
    }),

  restoreTask: (taskId, userId) =>
    request(`/api/tasks/${taskId}/restore`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  deleteTask: (taskId, userId) =>
    request(`/api/tasks/${taskId}?userId=${userId}`, {
      method: 'DELETE',
    }),

  getEmails: (userId) => request(`/api/emails?userId=${userId}`),

  sendTestEmail: (userId, targetDate) =>
    request('/api/emails/test', {
      method: 'POST',
      body: JSON.stringify({ userId, targetDate }),
    }),

  // Goal Tracker
  getGoals: (userId, sort = 'asc') =>
    request(`/api/goals?userId=${userId}&sort=${sort}`),

  createGoalTopic: (userId, title, subtopics) =>
    request('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ userId, title, subtopics }),
    }),

  addGoalSubtopics: (topicId, userId, title) =>
    request(`/api/goals/${topicId}/subtopics`, {
      method: 'POST',
      body: JSON.stringify({ userId, title }),
    }),

  toggleGoalSubtopic: (subtopicId, userId) =>
    request(`/api/goal-subtopics/${subtopicId}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ userId }),
    }),

  deleteGoalSubtopic: (subtopicId, userId) =>
    request(`/api/goal-subtopics/${subtopicId}?userId=${userId}`, {
      method: 'DELETE',
    }),

  deleteGoalTopic: (topicId, userId) =>
    request(`/api/goals/${topicId}?userId=${userId}`, {
      method: 'DELETE',
    }),
};
