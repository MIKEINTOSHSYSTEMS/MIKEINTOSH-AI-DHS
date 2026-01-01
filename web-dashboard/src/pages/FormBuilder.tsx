import React, { useState, useEffect, useCallback } from 'react';
import {
  Grid,
  Paper,
  Box,
  Typography,
  Button,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Switch,
  FormControlLabel,
  Divider,
  Chip,
  Alert,
  Snackbar,
  Tabs,
  Tab,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  DragIndicator as DragIcon,
  Settings as SettingsIcon,
  Visibility as PreviewIcon,
  Save as SaveIcon,
  Publish as PublishIcon,
  ContentCopy as DuplicateIcon,
  Code as CodeIcon,
  Translate as TranslateIcon,
  Lock as LockIcon,
} from '@mui/icons-material';
import { DragDropContext, Droppable, Draggable } from 'react-beautiful-dnd';
import { useForm, Controller, useFieldArray } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';
import { useSelector, useDispatch } from 'react-redux';
import { useParams, useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';

import { RootState } from '../store';
import { createForm, updateForm, publishForm, duplicateForm } from '../store/slices/formsSlice';
import { Layout } from '../components/Layout';
import { FieldEditor } from '../components/forms/FieldEditor';
import { LogicBuilder } from '../components/forms/LogicBuilder';
import { TranslationEditor } from '../components/forms/TranslationEditor';
import { AccessControlEditor } from '../components/forms/AccessControlEditor';
import { FormPreview } from '../components/forms/FormPreview';
import { TemplateSelector } from '../components/forms/TemplateSelector';
import { JsonEditor } from '../components/forms/JsonEditor';

const fieldTypes = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'time', label: 'Time' },
  { value: 'datetime', label: 'Date & Time' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'dropdown', label: 'Dropdown' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'radio', label: 'Radio Group' },
  { value: 'rating', label: 'Rating' },
  { value: 'boolean', label: 'Yes/No' },
  { value: 'gps', label: 'GPS Location' },
  { value: 'photo', label: 'Photo' },
  { value: 'signature', label: 'Signature' },
  { value: 'barcode', label: 'Barcode' },
  { value: 'voice', label: 'Voice Recording' },
  { value: 'calculated', label: 'Calculated Field' },
  { value: 'expression', label: 'Expression' },
  { value: 'html', label: 'HTML Content' },
  { value: 'file', label: 'File Upload' },
];

const validationSchema = yup.object({
  name: yup.string().required('Form name is required'),
  description: yup.string(),
  category: yup.string().required('Category is required'),
  schema: yup.object({
    title: yup.string().required('Form title is required'),
    pages: yup.array().of(
      yup.object({
        id: yup.string().required(),
        title: yup.string().required('Page title is required'),
        description: yup.string(),
        elements: yup.array().of(
          yup.object({
            type: yup.string().required('Field type is required'),
            name: yup.string().required('Field name is required'),
            title: yup.string().required('Field title is required'),
          })
        ),
      })
    ),
  }),
});

export const FormBuilder = () => {
  const { formId, templateId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { enqueueSnackbar } = useSnackbar();

  const { forms, loading } = useSelector((state: RootState) => state.forms);
  const { user } = useSelector((state: RootState) => state.auth);

  const [activeTab, setActiveTab] = useState(0);
  const [showPreview, setShowPreview] = useState(false);
  const [showJsonEditor, setShowJsonEditor] = useState(false);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [showLogicBuilder, setShowLogicBuilder] = useState(false);
  const [showTranslationEditor, setShowTranslationEditor] = useState(false);
  const [showAccessControl, setShowAccessControl] = useState(false);
  const [selectedFieldIndex, setSelectedFieldIndex] = useState<number | null>(null);
  const [currentPageIndex, setCurrentPageIndex] = useState(0);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors, isDirty },
  } = useForm({
    resolver: yupResolver(validationSchema),
    defaultValues: {
      name: '',
      description: '',
      category: 'HEALTH',
      status: 'DRAFT',
      schema: {
        version: '1.0.0',
        title: '',
        pages: [
          {
            id: 'page_1',
            title: 'Page 1',
            description: '',
            elements: [],
          },
        ],
      },
      logic: {
        skipLogic: [],
        validationRules: [],
        calculations: [],
      },
      settings: {
        allowAnonymous: false,
        requireAuthentication: true,
        allowMultipleSubmissions: true,
        showProgressBar: true,
        showPageNumbers: true,
        showQuestionNumbers: true,
      },
      translations: {},
      accessControl: {},
      metadata: {},
      isActive: true,
    },
  });

  const { fields: pages, append: appendPage, remove: removePage } = useFieldArray({
    control,
    name: 'schema.pages',
  });

  const currentPage = watch(`schema.pages.${currentPageIndex}`);
  const currentFields = currentPage?.elements || [];

  useEffect(() => {
    if (formId) {
      const existingForm = forms.find(f => f.id === formId);
      if (existingForm) {
        Object.keys(existingForm).forEach(key => {
          if (key in getValues()) {
            setValue(key as any, existingForm[key]);
          }
        });
      }
    } else if (templateId) {
      loadTemplate(templateId);
    }
  }, [formId, templateId]);

  const loadTemplate = async (templateId: string) => {
    try {
      // Load template from API or local templates
      const templates = {
        malaria: {
          name: 'Malaria Assessment',
          category: 'HEALTH',
          schema: {
            title: 'Malaria Assessment Form',
            pages: [
              {
                id: 'patient_info',
                title: 'Patient Information',
                elements: [
                  {
                    type: 'text',
                    name: 'patient_name',
                    title: 'Patient Name',
                    isRequired: true,
                  },
                  {
                    type: 'date',
                    name: 'visit_date',
                    title: 'Visit Date',
                    isRequired: true,
                    defaultValue: new Date().toISOString().split('T')[0],
                  },
                ],
              },
            ],
          },
        },
      };

      if (templates[templateId]) {
        const template = templates[templateId];
        setValue('name', template.name);
        setValue('category', template.category);
        setValue('schema', template.schema);
        enqueueSnackbar(`Template "${template.name}" loaded`, { variant: 'success' });
      }
    } catch (error) {
      enqueueSnackbar('Failed to load template', { variant: 'error' });
    }
  };

  const onSubmit = async (data: any) => {
    try {
      if (formId) {
        await dispatch(updateForm({ id: formId, ...data }));
        enqueueSnackbar('Form updated successfully', { variant: 'success' });
      } else {
        const result = await dispatch(createForm(data));
        enqueueSnackbar('Form created successfully', { variant: 'success' });
        navigate(`/forms/builder/${result.payload.id}`);
      }
    } catch (error) {
      enqueueSnackbar('Failed to save form', { variant: 'error' });
    }
  };

  const handlePublish = async () => {
    try {
      const data = getValues();
      if (!formId) {
        const result = await dispatch(createForm({ ...data, status: 'PUBLISHED' }));
        enqueueSnackbar('Form created and published', { variant: 'success' });
        navigate(`/forms/builder/${result.payload.id}`);
      } else {
        await dispatch(publishForm(formId));
        enqueueSnackbar('Form published successfully', { variant: 'success' });
      }
    } catch (error) {
      enqueueSnackbar('Failed to publish form', { variant: 'error' });
    }
  };

  const handleDuplicate = async () => {
    if (!formId) return;
    try {
      await dispatch(duplicateForm(formId));
      enqueueSnackbar('Form duplicated successfully', { variant: 'success' });
    } catch (error) {
      enqueueSnackbar('Failed to duplicate form', { variant: 'error' });
    }
  };

  const addField = (fieldType: string) => {
    const fieldName = `field_${Date.now()}`;
    const newField = {
      type: fieldType,
      name: fieldName,
      title: `New ${fieldType.charAt(0).toUpperCase() + fieldType.slice(1)} Field`,
      isRequired: false,
    };

    const currentElements = getValues(`schema.pages.${currentPageIndex}.elements`) || [];
    setValue(`schema.pages.${currentPageIndex}.elements`, [...currentElements, newField]);
    setSelectedFieldIndex(currentElements.length);
  };

  const updateField = (index: number, updates: any) => {
    const fieldPath = `schema.pages.${currentPageIndex}.elements.${index}`;
    const currentField = getValues(fieldPath);
    setValue(fieldPath, { ...currentField, ...updates });
  };

  const removeField = (index: number) => {
    const currentElements = getValues(`schema.pages.${currentPageIndex}.elements`) || [];
    const newElements = [...currentElements];
    newElements.splice(index, 1);
    setValue(`schema.pages.${currentPageIndex}.elements`, newElements);
    if (selectedFieldIndex === index) {
      setSelectedFieldIndex(null);
    } else if (selectedFieldIndex > index) {
      setSelectedFieldIndex(selectedFieldIndex - 1);
    }
  };

  const onDragEnd = (result: any) => {
    if (!result.destination) return;

    const currentElements = getValues(`schema.pages.${currentPageIndex}.elements`) || [];
    const [reorderedItem] = currentElements.splice(result.source.index, 1);
    currentElements.splice(result.destination.index, 0, reorderedItem);
    setValue(`schema.pages.${currentPageIndex}.elements`, currentElements);
  };

  const addPage = () => {
    const newPage = {
      id: `page_${pages.length + 1}`,
      title: `Page ${pages.length + 1}`,
      description: '',
      elements: [],
    };
    appendPage(newPage);
    setCurrentPageIndex(pages.length);
  };

  const removePage = (index: number) => {
    if (pages.length <= 1) {
      enqueueSnackbar('Form must have at least one page', { variant: 'warning' });
      return;
    }
    removePage(index);
    if (currentPageIndex >= index) {
      setCurrentPageIndex(Math.max(0, currentPageIndex - 1));
    }
  };

  const selectedField = selectedFieldIndex !== null 
    ? getValues(`schema.pages.${currentPageIndex}.elements.${selectedFieldIndex}`)
    : null;

  return (
    <Layout
      title={formId ? 'Edit Form' : 'Create New Form'}
      subtitle="Drag and drop form builder"
      loading={loading}
      action={
        <Box display="flex" gap={1}>
          <IconButton onClick={() => setShowPreview(true)}>
            <PreviewIcon />
          </IconButton>
          <IconButton onClick={() => setShowJsonEditor(true)}>
            <CodeIcon />
          </IconButton>
          <Button
            variant="outlined"
            startIcon={<SaveIcon />}
            onClick={handleSubmit(onSubmit)}
            disabled={!isDirty}
          >
            Save Draft
          </Button>
          <Button
            variant="contained"
            startIcon={<PublishIcon />}
            onClick={handlePublish}
          >
            Publish
          </Button>
        </Box>
      }
    >
      <Grid container spacing={3}>
        {/* Left Panel - Form Structure */}
        <Grid item xs={12} md={4}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="h6">Form Structure</Typography>
              <Button startIcon={<AddIcon />} onClick={() => setShowTemplateSelector(true)}>
                Template
              </Button>
            </Box>

            {/* Basic Info */}
            <Box mb={3}>
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Form Name"
                    fullWidth
                    margin="normal"
                    error={!!errors.name}
                    helperText={errors.name?.message}
                  />
                )}
              />
              <Controller
                name="description"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Description"
                    fullWidth
                    multiline
                    rows={2}
                    margin="normal"
                  />
                )}
              />
              <Controller
                name="category"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth margin="normal">
                    <InputLabel>Category</InputLabel>
                    <Select {...field} label="Category">
                      <MenuItem value="HEALTH">Health</MenuItem>
                      <MenuItem value="NUTRITION">Nutrition</MenuItem>
                      <MenuItem value="IMMUNIZATION">Immunization</MenuItem>
                      <MenuItem value="ANC">Antenatal Care</MenuItem>
                      <MenuItem value="PNC">Postnatal Care</MenuItem>
                      <MenuItem value="SURVEILLANCE">Surveillance</MenuItem>
                      <MenuItem value="ADMINISTRATIVE">Administrative</MenuItem>
                      <MenuItem value="OTHER">Other</MenuItem>
                    </Select>
                  </FormControl>
                )}
              />
            </Box>

            {/* Pages Tabs */}
            <Box mb={3}>
              <Typography variant="subtitle2" gutterBottom>
                Pages
              </Typography>
              <Box display="flex" flexWrap="wrap" gap={1} mb={2}>
                {pages.map((page, index) => (
                  <Chip
                    key={page.id}
                    label={page.title}
                    onClick={() => setCurrentPageIndex(index)}
                    onDelete={index > 0 ? () => removePage(index) : undefined}
                    color={currentPageIndex === index ? 'primary' : 'default'}
                    variant={currentPageIndex === index ? 'filled' : 'outlined'}
                  />
                ))}
                <Chip
                  icon={<AddIcon />}
                  label="Add Page"
                  onClick={addPage}
                  variant="outlined"
                />
              </Box>
            </Box>

            {/* Field Types */}
            <Box mb={3}>
              <Typography variant="subtitle2" gutterBottom>
                Add Field
              </Typography>
              <Grid container spacing={1}>
                {fieldTypes.map((type) => (
                  <Grid item xs={6} sm={4} key={type.value}>
                    <Button
                      fullWidth
                      variant="outlined"
                      size="small"
                      onClick={() => addField(type.value)}
                      sx={{ textTransform: 'none' }}
                    >
                      {type.label}
                    </Button>
                  </Grid>
                ))}
              </Grid>
            </Box>

            {/* Advanced Options */}
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Advanced Options
              </Typography>
              <Box display="flex" flexDirection="column" gap={1}>
                <Button
                  startIcon={<SettingsIcon />}
                  onClick={() => setShowLogicBuilder(true)}
                  variant="outlined"
                  size="small"
                >
                  Logic & Calculations
                </Button>
                <Button
                  startIcon={<TranslateIcon />}
                  onClick={() => setShowTranslationEditor(true)}
                  variant="outlined"
                  size="small"
                >
                  Translations
                </Button>
                <Button
                  startIcon={<LockIcon />}
                  onClick={() => setShowAccessControl(true)}
                  variant="outlined"
                  size="small"
                >
                  Access Control
                </Button>
                {formId && (
                  <Button
                    startIcon={<DuplicateIcon />}
                    onClick={handleDuplicate}
                    variant="outlined"
                    size="small"
                  >
                    Duplicate Form
                  </Button>
                )}
              </Box>
            </Box>
          </Paper>
        </Grid>

        {/* Center Panel - Field Editor */}
        <Grid item xs={12} md={5}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)} sx={{ mb: 2 }}>
              <Tab label="Page Design" />
              <Tab label="Form Settings" />
            </Tabs>

            {activeTab === 0 ? (
              <>
                <Box mb={2}>
                  <Controller
                    name={`schema.pages.${currentPageIndex}.title`}
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Page Title"
                        fullWidth
                        size="small"
                      />
                    )}
                  />
                  <Controller
                    name={`schema.pages.${currentPageIndex}.description`}
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Page Description"
                        fullWidth
                        multiline
                        rows={2}
                        margin="normal"
                        size="small"
                      />
                    )}
                  />
                </Box>

                <Typography variant="subtitle2" gutterBottom>
                  Fields ({currentFields.length})
                </Typography>

                {currentFields.length === 0 ? (
                  <Alert severity="info" sx={{ mt: 2 }}>
                    No fields added yet. Click "Add Field" to get started.
                  </Alert>
                ) : (
                  <DragDropContext onDragEnd={onDragEnd}>
                    <Droppable droppableId="fields">
                      {(provided) => (
                        <Box
                          {...provided.droppableProps}
                          ref={provided.innerRef}
                          sx={{ minHeight: 200 }}
                        >
                          {currentFields.map((field, index) => (
                            <Draggable
                              key={field.name}
                              draggableId={field.name}
                              index={index}
                            >
                              {(provided, snapshot) => (
                                <Paper
                                  ref={provided.innerRef}
                                  {...provided.draggableProps}
                                  elevation={snapshot.isDragging ? 3 : 1}
                                  sx={{
                                    p: 2,
                                    mb: 1,
                                    border: selectedFieldIndex === index 
                                      ? '2px solid #1976d2' 
                                      : '1px solid #e0e0e0',
                                    cursor: 'pointer',
                                    backgroundColor: selectedFieldIndex === index 
                                      ? '#f0f7ff' 
                                      : 'white',
                                  }}
                                  onClick={() => setSelectedFieldIndex(index)}
                                >
                                  <Box display="flex" alignItems="center" gap={1}>
                                    <Box {...provided.dragHandleProps}>
                                      <DragIcon />
                                    </Box>
                                    <Box flex={1}>
                                      <Typography variant="subtitle2">
                                        {field.title}
                                      </Typography>
                                      <Typography variant="caption" color="textSecondary">
                                        {field.type} • {field.isRequired ? 'Required' : 'Optional'}
                                      </Typography>
                                    </Box>
                                    <IconButton
                                      size="small"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        removeField(index);
                                      }}
                                    >
                                      <DeleteIcon fontSize="small" />
                                    </IconButton>
                                  </Box>
                                </Paper>
                              )}
                            </Draggable>
                          ))}
                          {provided.placeholder}
                        </Box>
                      )}
                    </Droppable>
                  </DragDropContext>
                )}
              </>
            ) : (
              <Box>
                <Typography variant="h6" gutterBottom>
                  Form Settings
                </Typography>
                <Controller
                  name="settings.allowAnonymous"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch {...field} checked={field.value} />}
                      label="Allow anonymous submissions"
                    />
                  )}
                />
                <Controller
                  name="settings.requireAuthentication"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch {...field} checked={field.value} />}
                      label="Require authentication"
                    />
                  )}
                />
                <Controller
                  name="settings.allowMultipleSubmissions"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch {...field} checked={field.value} />}
                      label="Allow multiple submissions"
                    />
                  )}
                />
                <Controller
                  name="settings.showProgressBar"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch {...field} checked={field.value} />}
                      label="Show progress bar"
                    />
                  )}
                />
                <Controller
                  name="settings.showPageNumbers"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch {...field} checked={field.value} />}
                      label="Show page numbers"
                    />
                  )}
                />
                <Controller
                  name="settings.showQuestionNumbers"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={<Switch {...field} checked={field.value} />}
                      label="Show question numbers"
                    />
                  )}
                />
              </Box>
            )}
          </Paper>
        </Grid>

        {/* Right Panel - Field Properties */}
        <Grid item xs={12} md={3}>
          <Paper elevation={2} sx={{ p: 2, height: '100%' }}>
            {selectedField ? (
              <FieldEditor
                field={selectedField}
                onUpdate={(updates) => updateField(selectedFieldIndex!, updates)}
              />
            ) : (
              <Box display="flex" alignItems="center" justifyContent="center" height="100%">
                <Typography color="textSecondary">
                  Select a field to edit its properties
                </Typography>
              </Box>
            )}
          </Paper>
        </Grid>
      </Grid>

      {/* Dialogs */}
      <TemplateSelector
        open={showTemplateSelector}
        onClose={() => setShowTemplateSelector(false)}
        onSelect={(templateId) => {
          loadTemplate(templateId);
          setShowTemplateSelector(false);
        }}
      />

      <LogicBuilder
        open={showLogicBuilder}
        onClose={() => setShowLogicBuilder(false)}
        logic={watch('logic')}
        fields={currentFields}
        onSave={(logic) => setValue('logic', logic)}
      />

      <TranslationEditor
        open={showTranslationEditor}
        onClose={() => setShowTranslationEditor(false)}
        translations={watch('translations')}
        fields={currentFields}
        onSave={(translations) => setValue('translations', translations)}
      />

      <AccessControlEditor
        open={showAccessControl}
        onClose={() => setShowAccessControl(false)}
        accessControl={watch('accessControl')}
        onSave={(accessControl) => setValue('accessControl', accessControl)}
      />

      <JsonEditor
        open={showJsonEditor}
        onClose={() => setShowJsonEditor(false)}
        data={getValues()}
        onSave={(data) => {
          Object.keys(data).forEach(key => {
            setValue(key as any, data[key]);
          });
          setShowJsonEditor(false);
        }}
      />

      <Dialog
        open={showPreview}
        onClose={() => setShowPreview(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Form Preview</DialogTitle>
        <DialogContent>
          <FormPreview form={getValues()} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowPreview(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Layout>
  );
};