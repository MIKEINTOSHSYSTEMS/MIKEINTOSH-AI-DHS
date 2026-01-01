"""
Task Optimization Model for HEW Scheduling
Uses OR-Tools for constraint optimization with machine learning predictions
"""
import logging
from datetime import datetime, timedelta
from typing import List, Dict, Any, Tuple, Optional
from dataclasses import dataclass
from enum import Enum

import numpy as np
import pandas as pd
from ortools.sat.python import cp_model
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import StandardScaler
import joblib
import redis
import json
from geopy.distance import geodesic

from ..utils.config import settings
from ..database import get_redis_client

logger = logging.getLogger(__name__)


class TaskPriority(Enum):
    CRITICAL = 4
    HIGH = 3
    MEDIUM = 2
    LOW = 1


class TaskType(Enum):
    VISIT = "visit"
    FOLLOW_UP = "follow_up"
    REFERRAL = "referral"
    ADMINISTRATIVE = "administrative"
    TRAINING = "training"


@dataclass
class Task:
    """Task data structure"""
    id: str
    type: TaskType
    priority: TaskPriority
    due_date: datetime
    estimated_duration: int  # minutes
    location: Tuple[float, float]  # (lat, lon)
    required_skills: List[str]
    required_equipment: List[str]
    patient_id: Optional[str] = None
    household_id: Optional[str] = None
    dependencies: List[str] = None
    metadata: Dict[str, Any] = None
    
    def __post_init__(self):
        if self.dependencies is None:
            self.dependencies = []
        if self.metadata is None:
            self.metadata = {}


@dataclass
class HEW:
    """HEW data structure"""
    id: str
    location: Tuple[float, float]  # (lat, lon)
    skills: List[str]
    equipment: List[str]
    working_hours: Tuple[int, int]  # (start_hour, end_hour)
    break_duration: int = 60  # minutes
    max_travel_distance: float = 20.0  # km
    metadata: Dict[str, Any] = None
    
    def __post_init__(self):
        if self.metadata is None:
            self.metadata = {}


class TaskOptimizer:
    """Optimizes task assignment and scheduling for HEWs"""
    
    def __init__(self):
        self.model = None
        self.scaler = StandardScaler()
        self.redis = get_redis_client()
        self.model_cache_key = "ml:task_optimizer:model"
        
    async def initialize(self):
        """Initialize the optimizer with trained model"""
        try:
            # Try to load from cache
            model_data = self.redis.get(self.model_cache_key)
            if model_data:
                self.model = joblib.load(model_data)
                logger.info("Loaded task optimizer model from cache")
            else:
                # Train new model
                await self._train_model()
        except Exception as e:
            logger.error(f"Failed to initialize task optimizer: {e}")
            await self._train_fallback_model()
    
    async def optimize_schedule(
        self,
        hews: List[HEW],
        tasks: List[Task],
        date: datetime,
        constraints: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Optimize task schedule for given HEWs and tasks
        
        Args:
            hews: List of HEWs
            tasks: List of tasks to schedule
            date: Schedule date
            constraints: Additional constraints
            
        Returns:
            Optimized schedule with assignments
        """
        try:
            # Filter tasks for the date
            daily_tasks = self._filter_daily_tasks(tasks, date)
            
            if not daily_tasks:
                return {"assignments": [], "metrics": {"total_tasks": 0}}
            
            # Predict travel times and task durations
            predictions = await self._predict_task_metrics(hews, daily_tasks)
            
            # Create optimization model
            model = cp_model.CpModel()
            
            # Create variables and constraints
            assignments = self._create_optimization_model(
                model, hews, daily_tasks, predictions, constraints
            )
            
            # Set objective function
            self._set_objective_function(model, assignments, daily_tasks, predictions)
            
            # Solve the model
            solver = cp_model.CpSolver()
            solver.parameters.max_time_in_seconds = 30.0
            solver.parameters.num_search_workers = 8
            solver.parameters.log_search_progress = False
            
            status = solver.Solve(model)
            
            if status in [cp_model.OPTIMAL, cp_model.FEASIBLE]:
                return self._extract_solution(
                    solver, assignments, hews, daily_tasks, predictions, date
                )
            else:
                logger.warning("No optimal solution found, using heuristic")
                return await self._heuristic_schedule(hews, daily_tasks, date)
                
        except Exception as e:
            logger.error(f"Optimization failed: {e}")
            return await self._heuristic_schedule(hews, tasks, date)
    
    async def predict_task_completion(
        self,
        task: Task,
        hew: HEW,
        weather_data: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Predict task completion probability and time
        
        Args:
            task: Task to predict
            hew: HEW assigned to task
            weather_data: Weather conditions
            
        Returns:
            Prediction results
        """
        try:
            # Prepare features
            features = self._prepare_prediction_features(task, hew, weather_data)
            
            # Make predictions
            if self.model:
                # Use ML model
                features_array = self.scaler.transform([features])
                prediction = self.model.predict(features_array)[0]
                confidence = self.model.predict_proba(features_array)[0].max()
            else:
                # Use rule-based fallback
                prediction = self._rule_based_prediction(features)
                confidence = 0.7
            
            return {
                "completion_probability": float(confidence),
                "estimated_time": float(prediction),
                "risk_factors": self._identify_risk_factors(features),
                "recommendations": self._generate_recommendations(features)
            }
            
        except Exception as e:
            logger.error(f"Prediction failed: {e}")
            return {
                "completion_probability": 0.5,
                "estimated_time": task.estimated_duration * 1.5,
                "risk_factors": ["prediction_failed"],
                "recommendations": ["manual_review_needed"]
            }
    
    async def detect_anomalies(
        self,
        task_data: List[Dict[str, Any]],
        window_size: int = 7
    ) -> List[Dict[str, Any]]:
        """
        Detect anomalous patterns in task completion
        
        Args:
            task_data: Historical task data
            window_size: Rolling window size
            
        Returns:
            List of detected anomalies
        """
        try:
            df = pd.DataFrame(task_data)
            df['timestamp'] = pd.to_datetime(df['timestamp'])
            df.set_index('timestamp', inplace=True)
            
            anomalies = []
            
            # Detect statistical anomalies
            numeric_cols = ['duration', 'travel_distance', 'completion_rate']
            for col in numeric_cols:
                if col in df.columns:
                    col_anomalies = self._detect_statistical_anomalies(df[col], window_size)
                    anomalies.extend(col_anomalies)
            
            # Detect pattern anomalies using clustering
            pattern_anomalies = self._detect_pattern_anomalies(df)
            anomalies.extend(pattern_anomalies)
            
            # Filter and rank anomalies
            ranked_anomalies = self._rank_anomalies(anomalies)
            
            return ranked_anomalies[:10]  # Return top 10 anomalies
            
        except Exception as e:
            logger.error(f"Anomaly detection failed: {e}")
            return []
    
    async def recommend_improvements(
        self,
        schedule: Dict[str, Any],
        historical_data: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Recommend improvements to schedule
        
        Args:
            schedule: Current schedule
            historical_data: Historical performance data
            
        Returns:
            List of improvement recommendations
        """
        recommendations = []
        
        try:
            # Analyze travel efficiency
            travel_recommendations = self._analyze_travel_efficiency(schedule)
            recommendations.extend(travel_recommendations)
            
            # Analyze workload balance
            workload_recommendations = self._analyze_workload_balance(schedule)
            recommendations.extend(workload_recommendations)
            
            # Analyze skill utilization
            skill_recommendations = self._analyze_skill_utilization(schedule)
            recommendations.extend(skill_recommendations)
            
            # Predict bottlenecks
            bottleneck_recommendations = self._predict_bottlenecks(schedule, historical_data)
            recommendations.extend(bottleneck_recommendations)
            
            # Rank recommendations by impact
            ranked_recommendations = self._rank_recommendations(recommendations)
            
            return ranked_recommendations
            
        except Exception as e:
            logger.error(f"Improvement recommendation failed: {e}")
            return [
                {
                    "type": "error",
                    "priority": "high",
                    "title": "Analysis Failed",
                    "description": f"Failed to analyze schedule: {str(e)}",
                    "impact": 0.5,
                    "action": "manual_review"
                }
            ]
    
    def _filter_daily_tasks(self, tasks: List[Task], date: datetime) -> List[Task]:
        """Filter tasks for the given date"""
        return [
            task for task in tasks
            if task.due_date.date() == date.date()
            or (task.due_date.date() < date.date() and task.priority in [TaskPriority.CRITICAL, TaskPriority.HIGH])
        ]
    
    async def _predict_task_metrics(
        self,
        hews: List[HEW],
        tasks: List[Task]
    ) -> Dict[str, Dict[str, float]]:
        """Predict travel times and task durations"""
        predictions = {}
        
        for hew in hews:
            for task in tasks:
                key = f"{hew.id}_{task.id}"
                
                # Calculate distance
                distance = geodesic(hew.location, task.location).km
                
                # Predict travel time (assuming 5 km/h walking speed)
                travel_time = (distance / 5) * 60  # minutes
                
                # Adjust for terrain and weather (simplified)
                terrain_factor = self._get_terrain_factor(task.location)
                travel_time *= terrain_factor
                
                # Predict task duration with ML or rules
                if self.model:
                    features = self._prepare_prediction_features(task, hew)
                    features_array = self.scaler.transform([features])
                    task_duration = self.model.predict(features_array)[0]
                else:
                    task_duration = task.estimated_duration * self._get_complexity_factor(task)
                
                predictions[key] = {
                    "travel_time": travel_time,
                    "task_duration": task_duration,
                    "distance": distance
                }
        
        return predictions
    
    def _create_optimization_model(
        self,
        model: cp_model.CpModel,
        hews: List[HEW],
        tasks: List[Task],
        predictions: Dict[str, Dict[str, float]],
        constraints: Optional[Dict[str, Any]]
    ) -> Dict[str, Any]:
        """Create optimization model with variables and constraints"""
        
        # Create assignment variables
        assignments = {}
        for i, hew in enumerate(hews):
            for j, task in enumerate(tasks):
                var_name = f"assign_{hew.id}_{task.id}"
                assignments[var_name] = model.NewBoolVar(var_name)
        
        # Each task assigned to at most one HEW
        for j, task in enumerate(tasks):
            task_vars = [assignments[f"assign_{hew.id}_{task.id}"] for hew in hews]
            model.Add(sum(task_vars) <= 1)
        
        # HEW capacity constraints
        for i, hew in enumerate(hews):
            hew_tasks = []
            total_duration = 0
            
            for j, task in enumerate(tasks):
                key = f"{hew.id}_{task.id}"
                if key in predictions:
                    task_time = predictions[key]["travel_time"] + predictions[key]["task_duration"]
                    
                    # Create intermediate variable for weighted sum
                    weighted_time = model.NewIntVar(0, 24*60, f"weighted_{key}")
                    model.Add(weighted_time == assignments[f"assign_{hew.id}_{task.id}"] * int(task_time))
                    
                    hew_tasks.append(weighted_time)
                    total_duration += task_time
            
            # HEW cannot exceed working hours (with breaks)
            max_work_minutes = (hew.working_hours[1] - hew.working_hours[0]) * 60 - hew.break_duration
            model.Add(sum(hew_tasks) <= max_work_minutes)
        
        # Skill and equipment constraints
        for i, hew in enumerate(hews):
            for j, task in enumerate(tasks):
                # Check if HEW has required skills
                has_skills = all(skill in hew.skills for skill in task.required_skills)
                
                # Check if HEW has required equipment
                has_equipment = all(eq in hew.equipment for eq in task.required_equipment)
                
                if not (has_skills and has_equipment):
                    model.Add(assignments[f"assign_{hew.id}_{task.id}"] == 0)
        
        # Travel distance constraints
        for i, hew in enumerate(hews):
            for j, task in enumerate(tasks):
                key = f"{hew.id}_{task.id}"
                if key in predictions and predictions[key]["distance"] > hew.max_travel_distance:
                    model.Add(assignments[f"assign_{hew.id}_{task.id}"] == 0)
        
        # Task dependency constraints
        for task in tasks:
            if task.dependencies:
                for dep_id in task.dependencies:
                    # Find dependency task
                    dep_task = next((t for t in tasks if t.id == dep_id), None)
                    if dep_task:
                        # Ensure dependency is assigned before dependent task
                        # (simplified constraint - in reality would need time sequencing)
                        pass
        
        # Additional custom constraints
        if constraints:
            self._apply_custom_constraints(model, assignments, hews, tasks, constraints)
        
        return assignments
    
    def _set_objective_function(
        self,
        model: cp_model.CpModel,
        assignments: Dict[str, Any],
        tasks: List[Task],
        predictions: Dict[str, Dict[str, float]]
    ):
        """Set optimization objective function"""
        
        # Objectives to optimize
        objectives = []
        
        # 1. Maximize priority-weighted task completion
        priority_weights = []
        for hew in hews:
            for task in tasks:
                key = f"{hew.id}_{task.id}"
                if key in predictions:
                    weight = task.priority.value * 100  # Weight by priority
                    var = assignments[f"assign_{hew.id}_{task.id}"]
                    weighted_var = model.NewIntVar(0, 1000, f"priority_{key}")
                    model.Add(weighted_var == var * weight)
                    priority_weights.append(weighted_var)
        
        # 2. Minimize total travel time
        travel_costs = []
        for hew in hews:
            for task in tasks:
                key = f"{hew.id}_{task.id}"
                if key in predictions:
                    travel_time = int(predictions[key]["travel_time"])
                    var = assignments[f"assign_{hew.id}_{task.id}"]
                    travel_cost = model.NewIntVar(0, 24*60, f"travel_{key}")
                    model.Add(travel_cost == var * travel_time)
                    travel_costs.append(travel_cost)
        
        # 3. Balance workload (minimize variance)
        # This is simplified - real implementation would be more complex
        
        # Combine objectives with weights
        total_priority = sum(priority_weights)
        total_travel = sum(travel_costs)
        
        # Weighted sum objective
        model.Maximize(total_priority * 10 - total_travel)
    
    def _extract_solution(
        self,
        solver: cp_model.CpSolver,
        assignments: Dict[str, Any],
        hews: List[HEW],
        tasks: List[Task],
        predictions: Dict[str, Dict[str, float]],
        date: datetime
    ) -> Dict[str, Any]:
        """Extract solution from solver"""
        
        solution = {
            "date": date.isoformat(),
            "assignments": [],
            "metrics": {
                "total_tasks": len(tasks),
                "assigned_tasks": 0,
                "total_travel_time": 0,
                "total_work_time": 0,
                "priority_score": 0,
                "efficiency_score": 0
            }
        }
        
        # Extract assignments
        assigned_tasks = 0
        total_travel = 0
        total_work = 0
        priority_score = 0
        
        schedule_sequences = {}
        
        for hew in hews:
            hew_tasks = []
            for task in tasks:
                var_name = f"assign_{hew.id}_{task.id}"
                if solver.Value(assignments[var_name]) == 1:
                    key = f"{hew.id}_{task.id}"
                    travel_time = predictions[key]["travel_time"]
                    task_duration = predictions[key]["task_duration"]
                    
                    hew_tasks.append({
                        "task_id": task.id,
                        "task_type": task.type.value,
                        "priority": task.priority.value,
                        "estimated_travel_time": travel_time,
                        "estimated_task_duration": task_duration,
                        "location": task.location,
                        "patient_id": task.patient_id,
                        "household_id": task.household_id,
                        "start_time": None,  # Will be sequenced later
                        "end_time": None
                    })
                    
                    assigned_tasks += 1
                    total_travel += travel_time
                    total_work += task_duration
                    priority_score += task.priority.value
            
            if hew_tasks:
                # Sequence tasks for this HEW
                sequenced_tasks = self._sequence_tasks(hew, hew_tasks, date)
                schedule_sequences[hew.id] = sequenced_tasks
        
        # Calculate efficiency metrics
        if assigned_tasks > 0:
            efficiency_score = self._calculate_efficiency_score(
                assigned_tasks, total_travel, total_work, priority_score
            )
        else:
            efficiency_score = 0
        
        # Build final schedule
        for hew_id, tasks_seq in schedule_sequences.items():
            solution["assignments"].append({
                "hew_id": hew_id,
                "tasks": tasks_seq,
                "total_travel_time": sum(t["estimated_travel_time"] for t in tasks_seq),
                "total_work_time": sum(t["estimated_task_duration"] for t in tasks_seq)
            })
        
        # Update metrics
        solution["metrics"].update({
            "assigned_tasks": assigned_tasks,
            "total_travel_time": total_travel,
            "total_work_time": total_work,
            "priority_score": priority_score,
            "efficiency_score": efficiency_score,
            "assignment_rate": assigned_tasks / len(tasks) if tasks else 0
        })
        
        return solution
    
    def _sequence_tasks(
        self,
        hew: HEW,
        tasks: List[Dict[str, Any]],
        date: datetime
    ) -> List[Dict[str, Any]]:
        """Sequence tasks in optimal order"""
        
        if not tasks:
            return []
        
        # Convert to DataFrame for sorting
        df = pd.DataFrame(tasks)
        
        # Sort by priority (descending) and travel time (ascending)
        df = df.sort_values(
            by=['priority', 'estimated_travel_time'],
            ascending=[False, True]
        ).reset_index(drop=True)
        
        # Schedule tasks with time slots
        start_hour = hew.working_hours[0]
        current_time = datetime.combine(date.date(), datetime.min.time()) + timedelta(hours=start_hour)
        
        scheduled_tasks = []
        
        for idx, row in df.iterrows():
            task_start = current_time
            task_end = task_start + timedelta(
                minutes=row['estimated_travel_time'] + row['estimated_task_duration']
            )
            
            # Check if within working hours
            end_hour = datetime.combine(date.date(), datetime.min.time()) + timedelta(hours=hew.working_hours[1])
            if task_end > end_hour:
                # Can't schedule this task today
                continue
            
            scheduled_task = row.to_dict()
            scheduled_task.update({
                "start_time": task_start.isoformat(),
                "end_time": task_end.isoformat(),
                "sequence": idx + 1
            })
            
            scheduled_tasks.append(scheduled_task)
            current_time = task_end + timedelta(minutes=15)  # Add buffer between tasks
        
        return scheduled_tasks
    
    async def _heuristic_schedule(
        self,
        hews: List[HEW],
        tasks: List[Task],
        date: datetime
    ) -> Dict[str, Any]:
        """Fallback heuristic scheduling"""
        
        # Simple greedy assignment
        sorted_tasks = sorted(tasks, key=lambda x: (-x.priority.value, x.due_date))
        sorted_hews = sorted(hews, key=lambda x: len(x.skills), reverse=True)
        
        assignments = []
        assigned_count = 0
        
        for task in sorted_tasks:
            # Find suitable HEW
            suitable_hew = None
            for hew in sorted_hews:
                has_skills = all(skill in hew.skills for skill in task.required_skills)
                has_equipment = all(eq in hew.equipment for eq in task.required_equipment)
                
                if has_skills and has_equipment:
                    suitable_hew = hew
                    break
            
            if suitable_hew:
                assignments.append({
                    "hew_id": suitable_hew.id,
                    "task_id": task.id,
                    "task_type": task.type.value,
                    "priority": task.priority.value
                })
                    assigned_count += 1
        
        return {
            "date": date.isoformat(),
            "assignments": assignments,
            "metrics": {
                "total_tasks": len(tasks),
                "assigned_tasks": assigned_count,
                "assignment_rate": assigned_count / len(tasks) if tasks else 0,
                "method": "heuristic"
            }
        }
    
    async def _train_model(self):
        """Train the ML model for task prediction"""
        try:
            # Load training data
            training_data = await self._load_training_data()
            
            if not training_data or len(training_data) < 100:
                logger.warning("Insufficient training data, using rule-based model")
                await self._train_fallback_model()
                return
            
            # Prepare features and labels
            X = []
            y = []
            
            for record in training_data:
                features = self._extract_features(record)
                label = record.get('actual_duration', record.get('estimated_duration', 60))
                
                if features and label:
                    X.append(features)
                    y.append(label)
            
            if len(X) < 50:
                logger.warning("Not enough samples for training")
                await self._train_fallback_model()
                return
            
            # Scale features
            X_scaled = self.scaler.fit_transform(X)
            
            # Train model
            self.model = RandomForestRegressor(
                n_estimators=100,
                max_depth=10,
                random_state=42,
                n_jobs=-1
            )
            self.model.fit(X_scaled, y)
            
            # Save to cache
            model_bytes = joblib.dumps(self.model)
            self.redis.setex(
                self.model_cache_key,
                24 * 3600,  # 24 hours
                model_bytes
            )
            
            logger.info(f"Task optimizer model trained with {len(X)} samples")
            
        except Exception as e:
            logger.error(f"Model training failed: {e}")
            await self._train_fallback_model()
    
    async def _train_fallback_model(self):
        """Create a simple rule-based model as fallback"""
        logger.info("Using rule-based fallback model")
        self.model = None  # Will use rule-based predictions
    
    def _prepare_prediction_features(
        self,
        task: Task,
        hew: HEW,
        weather_data: Optional[Dict[str, Any]] = None
    ) -> List[float]:
        """Prepare features for prediction"""
        features = [
            # Task features
            task.priority.value,
            task.estimated_duration,
            len(task.required_skills),
            len(task.required_equipment),
            # HEW features
            len(hew.skills),
            len(hew.equipment),
            hew.break_duration,
            # Distance features
            geodesic(hew.location, task.location).km,
            # Time features
            task.due_date.hour,
            task.due_date.weekday(),
            # Complexity factors
            self._get_task_complexity_score(task),
            self._get_hew_experience_score(hew),
        ]
        
        # Add weather features if available
        if weather_data:
            features.extend([
                weather_data.get('temperature', 25),
                weather_data.get('precipitation', 0),
                weather_data.get('wind_speed', 0),
            ])
        
        return features
    
    def _get_terrain_factor(self, location: Tuple[float, float]) -> float:
        """Get terrain difficulty factor (simplified)"""
        # In production, this would use elevation data
        # For now, return random factor
        return np.random.uniform(0.8, 1.5)
    
    def _get_complexity_factor(self, task: Task) -> float:
        """Get task complexity factor"""
        base_factor = 1.0
        if task.type == TaskType.FOLLOW_UP:
            base_factor *= 1.2
        elif task.type == TaskType.REFERRAL:
            base_factor *= 1.5
        
        if task.priority == TaskPriority.CRITICAL:
            base_factor *= 1.3
        
        return base_factor
    
    def _get_task_complexity_score(self, task: Task) -> float:
        """Calculate task complexity score"""
        score = 0.0
        score += len(task.required_skills) * 0.2
        score += len(task.required_equipment) * 0.1
        score += task.priority.value * 0.3
        
        if task.dependencies:
            score += len(task.dependencies) * 0.15
        
        return min(score, 1.0)
    
    def _get_hew_experience_score(self, hew: HEW) -> float:
        """Calculate HEW experience score"""
        # Simplified - in production, use actual experience data
        return min(len(hew.skills) * 0.2, 1.0)
    
    def _rule_based_prediction(self, features: List[float]) -> float:
        """Rule-based task duration prediction"""
        base_duration = features[1]  # estimated_duration
        
        # Adjust based on features
        complexity = features[10]  # complexity_score
        experience = features[11]  # experience_score
        
        adjustment = 1.0 + (complexity * 0.5) - (experience * 0.3)
        
        return base_duration * adjustment
    
    def _identify_risk_factors(self, features: List[float]) -> List[str]:
        """Identify risk factors from features"""
        risk_factors = []
        
        if features[0] >= 3:  # High priority
            risk_factors.append("high_priority")
        
        if features[7] > 10:  # Long distance
            risk_factors.append("long_travel_distance")
        
        if features[10] > 0.7:  # High complexity
            risk_factors.append("high_complexity")
        
        if features[11] < 0.3:  # Low experience
            risk_factors.append("low_experience")
        
        return risk_factors
    
    def _generate_recommendations(self, features: List[float]) -> List[str]:
        """Generate recommendations based on features"""
        recommendations = []
        
        if features[7] > 15:  # Very long distance
            recommendations.append("consider_alternative_transport")
        
        if features[10] > 0.8:  # Very high complexity
            recommendations.append("assign_with_supervisor")
        
        if len([rf for rf in self._identify_risk_factors(features)]) >= 3:
            recommendations.append("high_risk_monitor_closely")
        
        return recommendations
    
    def _detect_statistical_anomalies(
        self,
        series: pd.Series,
        window_size: int
    ) -> List[Dict[str, Any]]:
        """Detect statistical anomalies using rolling statistics"""
        anomalies = []
        
        # Calculate rolling statistics
        rolling_mean = series.rolling(window=window_size).mean()
        rolling_std = series.rolling(window=window_size).std()
        
        # Detect points outside 3 standard deviations
        upper_bound = rolling_mean + 3 * rolling_std
        lower_bound = rolling_mean - 3 * rolling_std
        
        for idx in range(len(series)):
            if idx >= window_size:
                value = series.iloc[idx]
                if value > upper_bound.iloc[idx] or value < lower_bound.iloc[idx]:
                    anomalies.append({
                        "timestamp": series.index[idx].isoformat(),
                        "value": float(value),
                        "metric": series.name,
                        "type": "statistical_outlier",
                        "severity": "medium",
                        "description": f"Value {value:.2f} is outside normal range"
                    })
        
        return anomalies
    
    def _detect_pattern_anomalies(self, df: pd.DataFrame) -> List[Dict[str, Any]]:
        """Detect pattern-based anomalies"""
        anomalies = []
        
        # Simple pattern detection
        if 'completion_rate' in df.columns:
            # Detect sudden drops in completion rate
            completion_rate = df['completion_rate']
            rate_change = completion_rate.diff().abs()
            
            for idx in range(1, len(rate_change)):
                if rate_change.iloc[idx] > 0.3:  # More than 30% change
                    anomalies.append({
                        "timestamp": completion_rate.index[idx].isoformat(),
                        "value": float(completion_rate.iloc[idx]),
                        "metric": "completion_rate",
                        "type": "sudden_change",
                        "severity": "high",
                        "description": f"Completion rate changed by {rate_change.iloc[idx]:.1%}"
                    })
        
        return anomalies
    
    def _rank_anomalies(self, anomalies: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Rank anomalies by severity and recency"""
        if not anomalies:
            return []
        
        # Add score based on severity and recency
        severity_scores = {
            "critical": 100,
            "high": 75,
            "medium": 50,
            "low": 25
        }
        
        for anomaly in anomalies:
            # Base score from severity
            base_score = severity_scores.get(anomaly.get("severity", "medium"), 50)
            
            # Adjust for recency (if timestamp available)
            if "timestamp" in anomaly:
                try:
                    timestamp = pd.Timestamp(anomaly["timestamp"])
                    days_ago = (pd.Timestamp.now() - timestamp).days
                    recency_factor = max(0, 1 - (days_ago / 30))  # Decay over 30 days
                    base_score *= (1 + recency_factor)
                except:
                    pass
            
            anomaly["score"] = base_score
        
        # Sort by score descending
        return sorted(anomalies, key=lambda x: x.get("score", 0), reverse=True)
    
    def _analyze_travel_efficiency(self, schedule: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Analyze travel efficiency in schedule"""
        recommendations = []
        
        try:
            total_travel = schedule.get("metrics", {}).get("total_travel_time", 0)
            total_tasks = schedule.get("metrics", {}).get("assigned_tasks", 0)
            
            if total_tasks > 0:
                avg_travel_per_task = total_travel / total_tasks
                
                if avg_travel_per_task > 30:  # More than 30 minutes per task
                    recommendations.append({
                        "type": "travel_optimization",
                        "priority": "high",
                        "title": "High Travel Time",
                        "description": f"Average travel time per task is {avg_travel_per_task:.1f} minutes",
                        "impact": 0.8,
                        "action": "recluster_tasks_by_location",
                        "estimated_improvement": "Reduce travel time by 20-30%"
                    })
                
                # Check for backtracking patterns
                for assignment in schedule.get("assignments", []):
                    tasks = assignment.get("tasks", [])
                    if len(tasks) >= 3:
                        # Simple backtracking detection
                        locations = [task.get("location") for task in tasks if task.get("location")]
                        if len(locations) >= 3:
                            # Calculate if route is efficient
                            total_distance = 0
                            for i in range(len(locations) - 1):
                                dist = geodesic(locations[i], locations[i + 1]).km
                                total_distance += dist
                            
                            # Straight line distance
                            straight_dist = geodesic(locations[0], locations[-1]).km
                            
                            if total_distance > straight_dist * 1.5:  # 50% longer than necessary
                                recommendations.append({
                                    "type": "route_optimization",
                                    "priority": "medium",
                                    "title": "Inefficient Route",
                                    "description": f"Route is {total_distance/straight_dist:.1f}x longer than optimal",
                                    "impact": 0.6,
                                    "action": "optimize_route_sequence",
                                    "hew_id": assignment.get("hew_id"),
                                    "estimated_improvement": "Reduce travel distance by 30-40%"
                                })
        
        except Exception as e:
            logger.error(f"Travel analysis failed: {e}")
        
        return recommendations
    
    def _analyze_workload_balance(self, schedule: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Analyze workload balance across HEWs"""
        recommendations = []
        
        try:
            assignments = schedule.get("assignments", [])
            if len(assignments) < 2:
                return recommendations
            
            work_times = []
            travel_times = []
            
            for assignment in assignments:
                work_times.append(assignment.get("total_work_time", 0))
                travel_times.append(assignment.get("total_travel_time", 0))
            
            # Calculate variance
            work_variance = np.var(work_times) if work_times else 0
            travel_variance = np.var(travel_times) if travel_times else 0
            
            if work_variance > 3600:  # More than 1 hour variance
                recommendations.append({
                    "type": "workload_balance",
                    "priority": "medium",
                    "title": "Unbalanced Workload",
                    "description": f"Workload variance is {work_variance/3600:.1f} hours",
                    "impact": 0.7,
                    "action": "redistribute_tasks",
                    "estimated_improvement": "Improve fairness by 40-50%"
                })
            
            if travel_variance > 1800:  # More than 30 minutes variance
                recommendations.append({
                    "type": "travel_balance",
                    "priority": "low",
                    "title": "Unbalanced Travel",
                    "description": f"Travel time variance is {travel_variance/60:.1f} minutes",
                    "impact": 0.4,
                    "action": "balance_travel_distances",
                    "estimated_improvement": "Equalize travel times"
                })
        
        except Exception as e:
            logger.error(f"Workload analysis failed: {e}")
        
        return recommendations
    
    def _analyze_skill_utilization(self, schedule: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Analyze skill utilization efficiency"""
        recommendations = []
        
        try:
            # This would analyze if tasks are assigned to HEWs with appropriate skills
            # For now, return a placeholder recommendation
            recommendations.append({
                "type": "skill_optimization",
                "priority": "low",
                "title": "Skill Utilization Review",
                "description": "Review task assignments for optimal skill matching",
                "impact": 0.3,
                "action": "analyze_skill_task_matching",
                "estimated_improvement": "Improve efficiency by 10-15%"
            })
        
        except Exception as e:
            logger.error(f"Skill analysis failed: {e}")
        
        return recommendations
    
    def _predict_bottlenecks(
        self,
        schedule: Dict[str, Any],
        historical_data: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """Predict potential bottlenecks"""
        recommendations = []
        
        try:
            # Analyze schedule density
            total_scheduled_time = 0
            for assignment in schedule.get("assignments", []):
                total_scheduled_time += assignment.get("total_work_time", 0)
                total_scheduled_time += assignment.get("total_travel_time", 0)
            
            # Calculate utilization rate
            total_hew_hours = len(schedule.get("assignments", [])) * 8 * 60  # 8 hours per HEW in minutes
            utilization_rate = total_scheduled_time / total_hew_hours if total_hew_hours > 0 else 0
            
            if utilization_rate > 0.9:  # 90%+ utilization
                recommendations.append({
                    "type": "capacity_warning",
                    "priority": "high",
                    "title": "High Capacity Utilization",
                    "description": f"Schedule utilization is {utilization_rate:.0%}",
                    "impact": 0.9,
                    "action": "add_capacity_or_reschedule",
                    "estimated_improvement": "Reduce risk of delays by 60%"
                })
            
            # Check for time conflicts
            for assignment in schedule.get("assignments", []):
                tasks = assignment.get("tasks", [])
                for i in range(len(tasks) - 1):
                    end_time = pd.Timestamp(tasks[i].get("end_time", ""))
                    next_start = pd.Timestamp(tasks[i + 1].get("start_time", ""))
                    
                    if end_time and next_start and (next_start - end_time).seconds < 300:  # Less than 5 minutes gap
                        recommendations.append({
                            "type": "time_conflict",
                            "priority": "medium",
                            "title": "Tight Schedule",
                            "description": f"Only {(next_start - end_time).seconds/60:.1f} minutes between tasks",
                            "impact": 0.6,
                            "action": "add_buffer_time",
                            "hew_id": assignment.get("hew_id"),
                            "estimated_improvement": "Reduce risk of cascading delays"
                        })
        
        except Exception as e:
            logger.error(f"Bottleneck prediction failed: {e}")
        
        return recommendations
    
    def _rank_recommendations(self, recommendations: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Rank recommendations by priority and impact"""
        if not recommendations:
            return []
        
        priority_scores = {
            "high": 100,
            "medium": 66,
            "low": 33
        }
        
        for rec in recommendations:
            # Calculate score
            priority = rec.get("priority", "medium")
            impact = rec.get("impact", 0.5)
            
            base_score = priority_scores.get(priority, 50)
            rec["score"] = base_score * (1 + impact)
        
        # Sort by score descending
        return sorted(recommendations, key=lambda x: x.get("score", 0), reverse=True)
    
    def _calculate_efficiency_score(
        self,
        assigned_tasks: int,
        total_travel: float,
        total_work: float,
        priority_score: float
    ) -> float:
        """Calculate overall efficiency score"""
        if assigned_tasks == 0:
            return 0.0
        
        # Normalize metrics
        travel_efficiency = 1.0 - min(total_travel / (assigned_tasks * 30), 1.0)  # Target: 30min per task
        work_efficiency = min(total_work / (assigned_tasks * 60 * 8), 1.0)  # Target: 8 hours per HEW
        priority_efficiency = priority_score / (assigned_tasks * 4)  # Max priority is 4
        
        # Weighted average
        efficiency = (
            travel_efficiency * 0.3 +
            work_efficiency * 0.4 +
            priority_efficiency * 0.3
        )
        
        return min(max(efficiency, 0.0), 1.0)
    
    async def _load_training_data(self) -> List[Dict[str, Any]]:
        """Load training data from database or cache"""
        try:
            # Try to load from cache first
            cache_key = "ml:training_data:tasks"
            cached_data = self.redis.get(cache_key)
            
            if cached_data:
                return json.loads(cached_data)
            
            # In production, this would query the database
            # For now, return sample data
            sample_data = self._generate_sample_training_data()
            
            # Cache for future use
            self.redis.setex(cache_key, 3600, json.dumps(sample_data))
            
            return sample_data
            
        except Exception as e:
            logger.error(f"Failed to load training data: {e}")
            return []
    
    def _generate_sample_training_data(self) -> List[Dict[str, Any]]:
        """Generate sample training data for development"""
        data = []
        
        task_types = ["visit", "follow_up", "referral", "administrative"]
        priorities = [1, 2, 3, 4]
        skills = ["clinical", "counseling", "vaccination", "data_entry"]
        
        for i in range(100):
            record = {
                "task_id": f"task_{i}",
                "task_type": np.random.choice(task_types),
                "priority": np.random.choice(priorities),
                "estimated_duration": np.random.randint(30, 240),  # 30min to 4 hours
                "actual_duration": np.random.randint(20, 300),
                "required_skills": np.random.choice(skills, np.random.randint(1, 3)),
                "travel_distance": np.random.uniform(1, 20),
                "weather_temperature": np.random.uniform(15, 35),
                "hew_experience_years": np.random.randint(1, 10),
                "completion_status": np.random.choice(["completed", "partial", "failed"]),
                "timestamp": (datetime.now() - timedelta(days=np.random.randint(1, 90))).isoformat()
            }
            data.append(record)
        
        return data
    
    def _extract_features(self, record: Dict[str, Any]) -> List[float]:
        """Extract features from training record"""
        features = [
            float(record.get("priority", 2)),
            float(record.get("estimated_duration", 60)),
            float(len(record.get("required_skills", []))),
            float(record.get("travel_distance", 5)),
            float(record.get("weather_temperature", 25)),
            float(record.get("hew_experience_years", 3)),
            float(1 if record.get("completion_status") == "completed" else 0),
            float(datetime.fromisoformat(record["timestamp"]).hour if "timestamp" in record else 12),
            float(datetime.fromisoformat(record["timestamp"]).weekday() if "timestamp" in record else 0),
        ]
        
        # Add task type encoding
        task_type = record.get("task_type", "visit")
        type_features = {
            "visit": 0,
            "follow_up": 1,
            "referral": 2,
            "administrative": 3
        }
        features.append(float(type_features.get(task_type, 0)))
        
        return features
    
    def _apply_custom_constraints(
        self,
        model: cp_model.CpModel,
        assignments: Dict[str, Any],
        hews: List[HEW],
        tasks: List[Task],
        constraints: Dict[str, Any]
    ):
        """Apply custom constraints from configuration"""
        
        if "max_tasks_per_hew" in constraints:
            max_tasks = constraints["max_tasks_per_hew"]
            for hew in hews:
                hew_tasks = [assignments[f"assign_{hew.id}_{task.id}"] for task in tasks]
                model.Add(sum(hew_tasks) <= max_tasks)
        
        if "min_priority_coverage" in constraints:
            min_priority = constraints["min_priority_coverage"]
            for priority in range(min_priority, 5):
                priority_tasks = [
                    assignments[f"assign_{hew.id}_{task.id}"]
                    for hew in hews
                    for task in tasks
                    if task.priority.value >= priority
                ]
                if priority_tasks:
                    model.Add(sum(priority_tasks) >= 1)
        
        if "time_windows" in constraints:
            for time_window in constraints["time_windows"]:
                start_hour = time_window.get("start", 0)
                end_hour = time_window.get("end", 24)
                max_tasks_in_window = time_window.get("max_tasks", 999)
                
                # This would need more sophisticated implementation
                # considering actual task timing
                pass