import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  SafeAreaView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSelector, useDispatch } from 'react-redux';
import { Card, Title, Paragraph, FAB, Avatar, IconButton, Chip, Badge } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import * as Location from 'expo-location';

import { RootState } from '../store';
import { syncData, checkForUpdates } from '../store/slices/syncSlice';
import { fetchTasks } from '../store/slices/tasksSlice';
import { fetchHouseholds } from '../store/slices/householdsSlice';
import { fetchStats } from '../store/slices/statsSlice';
import { Layout } from '../components/Layout';
import { TaskList } from '../components/tasks/TaskList';
import { StatsCard } from '../components/dashboard/StatsCard';
import { QuickActions } from '../components/dashboard/QuickActions';
import { WeatherWidget } from '../components/dashboard/WeatherWidget';
import { OfflineIndicator } from '../components/OfflineIndicator';
import { LocationIndicator } from '../components/LocationIndicator';
import { BatteryIndicator } from '../components/BatteryIndicator';

export const HomeScreen = () => {
  const navigation = useNavigation();
  const dispatch = useDispatch();
  const { t } = useTranslation();
  
  const { user } = useSelector((state: RootState) => state.auth);
  const { tasks, loading: tasksLoading } = useSelector((state: RootState) => state.tasks);
  const { stats, loading: statsLoading } = useSelector((state: RootState) => state.stats);
  const { isOnline } = useSelector((state: RootState) => state.network);
  const { isSyncing, lastSync } = useSelector((state: RootState) => state.sync);
  
  const [refreshing, setRefreshing] = useState(false);
  const [location, setLocation] = useState<Location.LocationObject | null>(null);

  useEffect(() => {
    loadData();
    getLocation();
    
    // Set up interval for location updates
    const interval = setInterval(getLocation, 30000); // Every 30 seconds
    
    return () => clearInterval(interval);
  }, []);

  const loadData = async () => {
    try {
      await Promise.all([
        dispatch(fetchTasks()),
        dispatch(fetchHouseholds()),
        dispatch(fetchStats()),
        dispatch(checkForUpdates()),
      ]);
    } catch (error) {
      console.error('Error loading data:', error);
    }
  };

  const getLocation = async () => {
    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      });
      setLocation(location);
    } catch (error) {
      console.error('Error getting location:', error);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleSync = async () => {
    if (!isOnline) {
      Alert.alert(
        t('common.offline'),
        t('sync.offlineMessage'),
        [{ text: t('common.ok') }]
      );
      return;
    }
    
    try {
      await dispatch(syncData());
    } catch (error) {
      Alert.alert(t('common.error'), t('sync.errorMessage'));
    }
  };

  const handleTaskPress = (task: any) => {
    navigation.navigate('TaskDetail', { taskId: task.id });
  };

  const handleQuickAction = (action: string) => {
    switch (action) {
      case 'add_visit':
        navigation.navigate('NewVisit');
        break;
      case 'search_household':
        navigation.navigate('SearchHousehold');
        break;
      case 'quick_form':
        navigation.navigate('Forms');
        break;
      case 'emergency':
        navigation.navigate('Emergency');
        break;
    }
  };

  const urgentTasks = tasks.filter(task => 
    task.priority === 'HIGH' || task.priority === 'CRITICAL'
  );
  
  const todayTasks = tasks.filter(task => {
    const today = new Date().toDateString();
    const taskDate = new Date(task.dueDate).toDateString();
    return taskDate === today && task.status === 'PENDING';
  });

  return (
    <Layout
      title={t('screens.home.title')}
      showBack={false}
      headerRight={() => (
        <View style={styles.headerRight}>
          <OfflineIndicator />
          <LocationIndicator location={location} />
          <BatteryIndicator />
          <Avatar.Text size={32} label={`${user.firstName[0]}${user.lastName[0]}`} />
        </View>
      )}
    >
      <SafeAreaView style={styles.container}>
        <ScrollView
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          showsVerticalScrollIndicator={false}
        >
          {/* Welcome Section */}
          <Card style={styles.welcomeCard}>
            <Card.Content>
              <View style={styles.welcomeHeader}>
                <View>
                  <Title style={styles.welcomeTitle}>
                    {t('screens.home.welcome', { name: user.firstName })}
                  </Title>
                  <Paragraph style={styles.welcomeSubtitle}>
                    {user.healthPost || t('screens.home.defaultHealthPost')}
                  </Paragraph>
                </View>
                <Chip icon="sync" onPress={handleSync} disabled={isSyncing}>
                  {isSyncing ? t('common.syncing') : t('common.sync')}
                </Chip>
              </View>
              
              {lastSync && (
                <Paragraph style={styles.lastSync}>
                  {t('sync.lastSync')}: {new Date(lastSync).toLocaleTimeString()}
                </Paragraph>
              )}
            </Card.Content>
          </Card>

          {/* Quick Stats */}
          <View style={styles.statsRow}>
            <StatsCard
              title={t('stats.tasksToday')}
              value={todayTasks.length}
              icon="checkbox-marked-circle-outline"
              color="#4CAF50"
              onPress={() => navigation.navigate('Tasks')}
            />
            <StatsCard
              title={t('stats.households')}
              value={stats?.householdCount || 0}
              icon="home-outline"
              color="#2196F3"
              onPress={() => navigation.navigate('Households')}
            />
            <StatsCard
              title={t('stats.performance')}
              value={`${stats?.performanceScore || 0}%`}
              icon="trending-up"
              color="#FF9800"
              onPress={() => navigation.navigate('Performance')}
            />
          </View>

          {/* Weather Widget */}
          {location && (
            <WeatherWidget
              latitude={location.coords.latitude}
              longitude={location.coords.longitude}
            />
          )}

          {/* Quick Actions */}
          <QuickActions onActionPress={handleQuickAction} />

          {/* Urgent Tasks */}
          {urgentTasks.length > 0 && (
            <Card style={styles.sectionCard}>
              <Card.Content>
                <View style={styles.sectionHeader}>
                  <Title style={styles.sectionTitle}>
                    {t('tasks.urgent')}
                  </Title>
                  <Badge size={24} style={styles.badge}>
                    {urgentTasks.length}
                  </Badge>
                </View>
                <TaskList
                  tasks={urgentTasks.slice(0, 3)}
                  onTaskPress={handleTaskPress}
                  emptyMessage={t('tasks.noUrgentTasks')}
                />
                {urgentTasks.length > 3 && (
                  <TouchableOpacity
                    onPress={() => navigation.navigate('Tasks', { filter: 'urgent' })}
                  >
                    <Paragraph style={styles.seeAll}>
                      {t('common.seeAll')} ({urgentTasks.length})
                    </Paragraph>
                  </TouchableOpacity>
                )}
              </Card.Content>
            </Card>
          )}

          {/* Today's Tasks */}
          <Card style={styles.sectionCard}>
            <Card.Content>
              <View style={styles.sectionHeader}>
                <Title style={styles.sectionTitle}>
                  {t('tasks.today')}
                </Title>
                <Badge size={24} style={styles.badge}>
                  {todayTasks.length}
                </Badge>
              </View>
              <TaskList
                tasks={todayTasks.slice(0, 5)}
                onTaskPress={handleTaskPress}
                emptyMessage={t('tasks.noTasksToday')}
              />
              {todayTasks.length > 5 && (
                <TouchableOpacity
                  onPress={() => navigation.navigate('Tasks')}
                >
                  <Paragraph style={styles.seeAll}>
                    {t('common.seeAll')} ({todayTasks.length})
                  </Paragraph>
                </TouchableOpacity>
              )}
            </Card.Content>
          </Card>
        </ScrollView>

        {/* FAB for adding new tasks/visits */}
        <FAB
          style={styles.fab}
          icon="plus"
          onPress={() => navigation.navigate('NewVisit')}
        />
      </SafeAreaView>
    </Layout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  welcomeCard: {
    margin: 16,
    elevation: 4,
  },
  welcomeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: 'bold',
  },
  welcomeSubtitle: {
    fontSize: 14,
    color: '#666',
  },
  lastSync: {
    fontSize: 12,
    color: '#999',
    textAlign: 'right',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  sectionCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    flex: 1,
  },
  badge: {
    backgroundColor: '#FF5252',
  },
  seeAll: {
    color: '#2196F3',
    textAlign: 'right',
    marginTop: 8,
    fontWeight: '500',
  },
  fab: {
    position: 'absolute',
    margin: 16,
    right: 0,
    bottom: 0,
    backgroundColor: '#2196F3',
  },
});