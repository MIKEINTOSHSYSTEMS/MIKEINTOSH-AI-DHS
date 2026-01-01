import React, { useState, useEffect } from 'react';
import {
  Grid,
  Paper,
  Box,
  Typography,
  IconButton,
  Card,
  CardContent,
  LinearProgress,
  Chip,
  Button,
} from '@mui/material';
import {
  Refresh as RefreshIcon,
  ArrowUpward as ArrowUpIcon,
  ArrowDownward as ArrowDownIcon,
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  People as PeopleIcon,
  Home as HomeIcon,
  Assignment as TaskIcon,
  Assessment as AnalyticsIcon,
  Map as MapIcon,
} from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';
import { useSelector, useDispatch } from 'react-redux';
import { format, subDays, isToday } from 'date-fns';
import { useSnackbar } from 'notistack';

import { RootState } from '../store';
import { fetchDashboardStats, fetchRecentActivities } from '../store/slices/dashboardSlice';
import { fetchAlerts } from '../store/slices/alertsSlice';
import { Layout } from '../components/Layout';
import { StatsCard } from '../components/dashboard/StatsCard';
import { ActivityTimeline } from '../components/dashboard/ActivityTimeline';
import { PerformanceChart } from '../components/dashboard/PerformanceChart';
import { CoverageMap } from '../components/dashboard/CoverageMap';
import { AlertCard } from '../components/dashboard/AlertCard';
import { QuickActions } from '../components/dashboard/QuickActions';
import { SystemHealth } from '../components/dashboard/SystemHealth';
import { KPIChart } from '../components/dashboard/KPIChart';

export const Dashboard = () => {
  const theme = useTheme();
  const dispatch = useDispatch();
  const { enqueueSnackbar } = useSnackbar();

  const { user } = useSelector((state: RootState) => state.auth);
  const { stats, activities, loading } = useSelector((state: RootState) => state.dashboard);
  const { alerts } = useSelector((state: RootState) => state.alerts);

  const [timeRange, setTimeRange] = useState<'today' | 'week' | 'month'>('week');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadData();
    // Set up real-time updates
    const interval = setInterval(loadData, 30000); // Refresh every 30 seconds
    return () => clearInterval(interval);
  }, [timeRange]);

  const loadData = async () => {
    try {
      await Promise.all([
        dispatch(fetchDashboardStats({ timeRange })),
        dispatch(fetchRecentActivities()),
        dispatch(fetchAlerts()),
      ]);
    } catch (error) {
      enqueueSnackbar('Failed to load dashboard data', { variant: 'error' });
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
    enqueueSnackbar('Dashboard refreshed', { variant: 'success' });
  };

  const handleTimeRangeChange = (range: 'today' | 'week' | 'month') => {
    setTimeRange(range);
  };

  const criticalAlerts = alerts.filter(alert => alert.severity === 'CRITICAL');
  const warningAlerts = alerts.filter(alert => alert.severity === 'WARNING');

  return (
    <Layout
      title="Dashboard"
      subtitle={`Welcome back, ${user?.firstName} ${user?.lastName}`}
      action={
        <Box display="flex" alignItems="center" gap={2}>
          <Chip
            label="Today"
            onClick={() => handleTimeRangeChange('today')}
            color={timeRange === 'today' ? 'primary' : 'default'}
            variant={timeRange === 'today' ? 'filled' : 'outlined'}
          />
          <Chip
            label="This Week"
            onClick={() => handleTimeRangeChange('week')}
            color={timeRange === 'week' ? 'primary' : 'default'}
            variant={timeRange === 'week' ? 'filled' : 'outlined'}
          />
          <Chip
            label="This Month"
            onClick={() => handleTimeRangeChange('month')}
            color={timeRange === 'month' ? 'primary' : 'default'}
            variant={timeRange === 'month' ? 'filled' : 'outlined'}
          />
          <IconButton onClick={handleRefresh} disabled={refreshing}>
            <RefreshIcon />
          </IconButton>
        </Box>
      }
    >
      {loading ? (
        <LinearProgress />
      ) : (
        <Grid container spacing={3}>
          {/* System Health */}
          <Grid item xs={12}>
            <SystemHealth />
          </Grid>

          {/* Quick Stats */}
          <Grid item xs={12} md={3}>
            <StatsCard
              title="Active HEWs"
              value={stats?.activeHews || 0}
              total={stats?.totalHews || 0}
              icon={<PeopleIcon />}
              color={theme.palette.primary.main}
              trend={{ value: 12, isPositive: true }}
              subtitle="On duty today"
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <StatsCard
              title="Household Coverage"
              value={stats?.coveredHouseholds || 0}
              total={stats?.totalHouseholds || 0}
              icon={<HomeIcon />}
              color={theme.palette.success.main}
              trend={{ value: 8, isPositive: true }}
              subtitle={`${((stats?.coveredHouseholds / stats?.totalHouseholds) * 100 || 0).toFixed(1)}% coverage`}
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <StatsCard
              title="Completed Tasks"
              value={stats?.completedTasks || 0}
              total={stats?.totalTasks || 0}
              icon={<TaskIcon />}
              color={theme.palette.warning.main}
              trend={{ value: -5, isPositive: false }}
              subtitle={`${((stats?.completedTasks / stats?.totalTasks) * 100 || 0).toFixed(1)}% completion rate`}
            />
          </Grid>
          <Grid item xs={12} md={3}>
            <StatsCard
              title="Data Quality"
              value={`${stats?.dataQualityScore || 0}%`}
              icon={<AnalyticsIcon />}
              color={theme.palette.info.main}
              trend={{ value: 3, isPositive: true }}
              subtitle="Overall score"
            />
          </Grid>

          {/* Performance Overview */}
          <Grid item xs={12} md={8}>
            <Paper elevation={2} sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" gutterBottom>
                Performance Overview
              </Typography>
              <PerformanceChart data={stats?.performanceTrends || []} />
            </Paper>
          </Grid>

          {/* Quick Actions */}
          <Grid item xs={12} md={4}>
            <QuickActions />
          </Grid>

          {/* Coverage Map */}
          <Grid item xs={12} md={6}>
            <Paper elevation={2} sx={{ p: 3, height: '100%' }}>
              <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
                <Typography variant="h6">Coverage Map</Typography>
                <Button
                  size="small"
                  startIcon={<MapIcon />}
                  onClick={() => window.location.href = '/map'}
                >
                  View Full Map
                </Button>
              </Box>
              <CoverageMap />
            </Paper>
          </Grid>

          {/* Alerts */}
          <Grid item xs={12} md={6}>
            <Paper elevation={2} sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" gutterBottom>
                Recent Alerts
              </Typography>
              <Box mb={2}>
                {criticalAlerts.slice(0, 3).map((alert, index) => (
                  <AlertCard key={index} alert={alert} />
                ))}
                {warningAlerts.slice(0, 2).map((alert, index) => (
                  <AlertCard key={index} alert={alert} />
                ))}
              </Box>
              <Button
                fullWidth
                variant="outlined"
                onClick={() => window.location.href = '/alerts'}
              >
                View All Alerts ({alerts.length})
              </Button>
            </Paper>
          </Grid>

          {/* Activity Timeline */}
          <Grid item xs={12} md={6}>
            <Paper elevation={2} sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" gutterBottom>
                Recent Activity
              </Typography>
              <ActivityTimeline activities={activities.slice(0, 5)} />
              {activities.length > 5 && (
                <Button
                  fullWidth
                  variant="text"
                  onClick={() => window.location.href = '/activities'}
                >
                  Show More
                </Button>
              )}
            </Paper>
          </Grid>

          {/* Key KPIs */}
          <Grid item xs={12} md={6}>
            <Paper elevation={2} sx={{ p: 3, height: '100%' }}>
              <Typography variant="h6" gutterBottom>
                Key Performance Indicators
              </Typography>
              <KPIChart data={stats?.kpis || []} />
            </Paper>
          </Grid>

          {/* Regional Performance */}
          {stats?.regionalPerformance && (
            <Grid item xs={12}>
              <Paper elevation={2} sx={{ p: 3 }}>
                <Typography variant="h6" gutterBottom>
                  Regional Performance
                </Typography>
                <Grid container spacing={2}>
                  {stats.regionalPerformance.map((region, index) => (
                    <Grid item xs={12} sm={6} md={3} key={index}>
                      <Card variant="outlined">
                        <CardContent>
                          <Typography variant="subtitle2" gutterBottom>
                            {region.name}
                          </Typography>
                          <Box display="flex" alignItems="center" justifyContent="space-between">
                            <Typography variant="h5">
                              {region.score}%
                            </Typography>
                            <Chip
                              size="small"
                              label={region.trend > 0 ? '+' + region.trend : region.trend}
                              color={region.trend > 0 ? 'success' : region.trend < 0 ? 'error' : 'default'}
                              icon={region.trend > 0 ? <ArrowUpIcon /> : <ArrowDownIcon />}
                            />
                          </Box>
                          <LinearProgress
                            variant="determinate"
                            value={region.score}
                            sx={{ mt: 1 }}
                            color={region.score >= 80 ? 'success' : region.score >= 60 ? 'warning' : 'error'}
                          />
                        </CardContent>
                      </Card>
                    </Grid>
                  ))}
                </Grid>
              </Paper>
            </Grid>
          )}
        </Grid>
      )}
    </Layout>
  );
};