import React, { useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  Dimensions,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useDispatch, useSelector } from 'react-redux';
import {
  Card,
  Title,
  Paragraph,
  Button,
  TextInput,
  IconButton,
  Chip,
  Dialog,
  Portal,
  RadioButton,
  List,
  Switch,
  Divider,
} from 'react-native-paper';
import DraggableFlatList from 'react-native-draggable-flatlist';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

import { RootState } from '../../store';
import { saveForm, publishForm, duplicateForm } from '../../store/slices/formsSlice';
import { Layout } from '../../components/Layout';
import { FormFieldEditor } from '../../components/forms/FormFieldEditor';
import { FormPreview } from '../../components/forms/FormPreview';
import { FieldProperties } from '../../components/forms/FieldProperties';
import { LogicBuilder } from '../../components/forms/LogicBuilder';
import { TranslationEditor } from '../../components/forms/TranslationEditor';

const { width } = Dimensions.get('window');

export const FormBuilderScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const dispatch = useDispatch();
  const { t } = useTranslation();

  const { formId, templateId } = route.params || {};
  const { forms, loading } = useSelector((state: RootState) => state.forms);
  
  const [form, setForm] = useState({
    name: '',
    description: '',
    category: 'HEALTH',
    schema: {
      version: '1.0.0',
      title: '',
      pages: [{
        id: 'page1',
        title: 'Page 1',
        description: '',
        elements: [],
      }],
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
    status: 'DRAFT',
  });

  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [selectedField, setSelectedField] = useState<any>(null);
  const [showFieldDialog, setShowFieldDialog] = useState(false);
  const [showLogicDialog, setShowLogicDialog] = useState(false);
  const [showTranslationDialog, setShowTranslationDialog] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (formId) {
      const existingForm = forms.find(f => f.id === formId);
      if (existingForm) {
        setForm(existingForm);
      }
    } else if (templateId) {
      // Load template
      loadTemplate(templateId);
    }
  }, [formId, templateId]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!isDirty) {
        return;
      }

      e.preventDefault();
      Alert.alert(
        t('common.unsavedChanges'),
        t('forms.unsavedWarning'),
        [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('common.discard'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
          { text: t('common.save'), onPress: () => handleSave(false).then(() => navigation.dispatch(e.data.action)) },
        ]
      );
    });

    return unsubscribe;
  }, [navigation, isDirty]);

  const loadTemplate = async (templateId: string) => {
    // Load template logic
    const templates = {
      malaria_assessment: {
        name: t('forms.templates.malaria'),
        category: 'HEALTH',
        schema: {
          title: t('forms.templates.malaria'),
          pages: [{
            id: 'page1',
            title: t('forms.sections.patientInfo'),
            elements: [
              {
                type: 'text',
                name: 'patient_name',
                title: t('forms.fields.patientName'),
                isRequired: true,
              },
              {
                type: 'date',
                name: 'visit_date',
                title: t('forms.fields.visitDate'),
                isRequired: true,
                defaultValue: new Date().toISOString().split('T')[0],
              },
            ],
          }],
        },
      },
      // Add more templates
    };
  };

  const handleSave = async (publish = false) => {
    try {
      if (publish) {
        await dispatch(publishForm(form));
        Alert.alert(t('common.success'), t('forms.publishedSuccess'));
      } else {
        await dispatch(saveForm(form));
        Alert.alert(t('common.success'), t('forms.savedSuccess'));
      }
      setIsDirty(false);
    } catch (error) {
      Alert.alert(t('common.error'), error.message);
    }
  };

  const handleDuplicate = async () => {
    try {
      await dispatch(duplicateForm(form.id));
      Alert.alert(t('common.success'), t('forms.duplicatedSuccess'));
      navigation.goBack();
    } catch (error) {
      Alert.alert(t('common.error'), error.message);
    }
  };

  const addField = (fieldType: string) => {
    const fieldTypes = {
      text: {
        type: 'text',
        name: `field_${Date.now()}`,
        title: t('forms.fields.newTextField'),
        isRequired: false,
        inputType: 'text',
        placeholder: '',
      },
      number: {
        type: 'number',
        name: `field_${Date.now()}`,
        title: t('forms.fields.newNumberField'),
        isRequired: false,
        inputType: 'number',
        placeholder: '',
        validators: [
          { type: 'numeric', minValue: 0 },
        ],
      },
      date: {
        type: 'date',
        name: `field_${Date.now()}`,
        title: t('forms.fields.newDateField'),
        isRequired: false,
        inputType: 'date',
      },
      dropdown: {
        type: 'dropdown',
        name: `field_${Date.now()}`,
        title: t('forms.fields.newDropdown'),
        isRequired: false,
        choices: [
          { value: 'option1', text: t('forms.options.option1') },
          { value: 'option2', text: t('forms.options.option2') },
        ],
      },
      checkbox: {
        type: 'checkbox',
        name: `field_${Date.now()}`,
        title: t('forms.fields.newCheckbox'),
        isRequired: false,
        choices: [
          { value: 'option1', text: t('forms.options.option1') },
          { value: 'option2', text: t('forms.options.option2') },
        ],
      },
      gps: {
        type: 'gps',
        name: `location_${Date.now()}`,
        title: t('forms.fields.location'),
        isRequired: false,
        accuracy: 10,
      },
      photo: {
        type: 'photo',
        name: `photo_${Date.now()}`,
        title: t('forms.fields.photo'),
        isRequired: false,
        maxSize: 5, // MB
        imageWidth: 1024,
        imageHeight: 768,
      },
      signature: {
        type: 'signaturepad',
        name: `signature_${Date.now()}`,
        title: t('forms.fields.signature'),
        isRequired: false,
        backgroundColor: '#ffffff',
        penColor: '#000000',
      },
      calculated: {
        type: 'expression',
        name: `calculated_${Date.now()}`,
        title: t('forms.fields.calculated'),
        expression: '',
        displayStyle: 'decimal',
        precision: 2,
      },
    };

    const newField = fieldTypes[fieldType];
    if (newField) {
      const updatedForm = { ...form };
      updatedForm.schema.pages[currentPageIndex].elements.push(newField);
      setForm(updatedForm);
      setSelectedField(newField);
      setIsDirty(true);
      setShowFieldDialog(false);
    }
  };

  const updateField = (fieldIndex: number, updates: any) => {
    const updatedForm = { ...form };
    updatedForm.schema.pages[currentPageIndex].elements[fieldIndex] = {
      ...updatedForm.schema.pages[currentPageIndex].elements[fieldIndex],
      ...updates,
    };
    setForm(updatedForm);
    setIsDirty(true);
  };

  const deleteField = (fieldIndex: number) => {
    Alert.alert(
      t('common.confirmDelete'),
      t('forms.deleteFieldConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            const updatedForm = { ...form };
            updatedForm.schema.pages[currentPageIndex].elements.splice(fieldIndex, 1);
            setForm(updatedForm);
            setSelectedField(null);
            setIsDirty(true);
          },
        },
      ]
    );
  };

  const reorderFields = ({ data }: { data: any[] }) => {
    const updatedForm = { ...form };
    updatedForm.schema.pages[currentPageIndex].elements = data;
    setForm(updatedForm);
    setIsDirty(true);
  };

  const addPage = () => {
    const newPage = {
      id: `page${form.schema.pages.length + 1}`,
      title: `${t('forms.page')} ${form.schema.pages.length + 1}`,
      description: '',
      elements: [],
    };
    setForm({
      ...form,
      schema: {
        ...form.schema,
        pages: [...form.schema.pages, newPage],
      },
    });
    setCurrentPageIndex(form.schema.pages.length);
    setIsDirty(true);
  };

  const deletePage = (pageIndex: number) => {
    if (form.schema.pages.length <= 1) {
      Alert.alert(t('common.error'), t('forms.atLeastOnePage'));
      return;
    }

    Alert.alert(
      t('common.confirmDelete'),
      t('forms.deletePageConfirm'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            const updatedForm = { ...form };
            updatedForm.schema.pages.splice(pageIndex, 1);
            setForm(updatedForm);
            if (currentPageIndex >= updatedForm.schema.pages.length) {
              setCurrentPageIndex(updatedForm.schema.pages.length - 1);
            }
            setIsDirty(true);
          },
        },
      ]
    );
  };

  const renderFieldTypes = () => (
    <ScrollView style={styles.fieldTypesContainer}>
      <Title style={styles.fieldTypesTitle}>{t('forms.addField')}</Title>
      
      <View style={styles.fieldTypeGrid}>
        {[
          { type: 'text', icon: 'format-text', label: t('forms.fieldTypes.text') },
          { type: 'number', icon: 'numeric', label: t('forms.fieldTypes.number') },
          { type: 'date', icon: 'calendar', label: t('forms.fieldTypes.date') },
          { type: 'dropdown', icon: 'menu-down', label: t('forms.fieldTypes.dropdown') },
          { type: 'checkbox', icon: 'checkbox-multiple-marked', label: t('forms.fieldTypes.checkbox') },
          { type: 'radio', icon: 'radiobox-marked', label: t('forms.fieldTypes.radio') },
          { type: 'gps', icon: 'map-marker', label: t('forms.fieldTypes.gps') },
          { type: 'photo', icon: 'camera', label: t('forms.fieldTypes.photo') },
          { type: 'signature', icon: 'draw', label: t('forms.fieldTypes.signature') },
          { type: 'calculated', icon: 'calculator', label: t('forms.fieldTypes.calculated') },
          { type: 'barcode', icon: 'barcode', label: t('forms.fieldTypes.barcode') },
          { type: 'voice', icon: 'microphone', label: t('forms.fieldTypes.voice') },
        ].map((fieldType) => (
          <TouchableOpacity
            key={fieldType.type}
            style={styles.fieldTypeButton}
            onPress={() => addField(fieldType.type)}
          >
            <IconButton icon={fieldType.icon} size={24} />
            <Paragraph style={styles.fieldTypeLabel}>{fieldType.label}</Paragraph>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );

  return (
    <Layout
      title={form.name || t('forms.newForm')}
      showBack={true}
      loading={loading}
      headerRight={() => (
        <View style={styles.headerRight}>
          <IconButton
            icon="eye"
            onPress={() => setShowPreview(true)}
            disabled={!form.schema.pages[currentPageIndex]?.elements.length}
          />
          <IconButton
            icon="content-save"
            onPress={() => handleSave(false)}
            disabled={!isDirty}
          />
          {form.status === 'DRAFT' && (
            <Button
              mode="contained"
              onPress={() => handleSave(true)}
              disabled={!form.schema.pages.some(page => page.elements.length > 0)}
            >
              {t('forms.publish')}
            </Button>
          )}
        </View>
      )}
    >
      <View style={styles.container}>
        {/* Form Header */}
        <Card style={styles.formHeaderCard}>
          <Card.Content>
            <TextInput
              label={t('forms.formName')}
              value={form.name}
              onChangeText={(text) => {
                setForm({ ...form, name: text });
                setIsDirty(true);
              }}
              style={styles.formNameInput}
            />
            <TextInput
              label={t('forms.description')}
              value={form.description}
              onChangeText={(text) => {
                setForm({ ...form, description: text });
                setIsDirty(true);
              }}
              multiline
              numberOfLines={2}
            />
            <View style={styles.formMeta}>
              <Chip icon="tag">{form.category}</Chip>
              <Chip icon="information">{form.status}</Chip>
              <Chip icon="clock">
                v{form.schema.version}
              </Chip>
            </View>
          </Card.Content>
        </Card>

        {/* Pages Tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.pagesContainer}>
            {form.schema.pages.map((page, index) => (
              <TouchableOpacity
                key={page.id}
                style={[
                  styles.pageTab,
                  currentPageIndex === index && styles.pageTabActive,
                ]}
                onPress={() => setCurrentPageIndex(index)}
                onLongPress={() => deletePage(index)}
              >
                <Paragraph
                  style={[
                    styles.pageTabText,
                    currentPageIndex === index && styles.pageTabTextActive,
                  ]}
                >
                  {page.title}
                </Paragraph>
                {form.schema.pages.length > 1 && (
                  <IconButton
                    icon="close"
                    size={16}
                    onPress={() => deletePage(index)}
                    style={styles.pageCloseButton}
                  />
                )}
              </TouchableOpacity>
            ))}
            <Button
              mode="outlined"
              icon="plus"
              onPress={addPage}
              style={styles.addPageButton}
            >
              {t('forms.addPage')}
            </Button>
          </View>
        </ScrollView>

        {/* Current Page Editor */}
        {form.schema.pages[currentPageIndex] && (
          <Card style={styles.pageEditorCard}>
            <Card.Content>
              <View style={styles.pageHeader}>
                <TextInput
                  label={t('forms.pageTitle')}
                  value={form.schema.pages[currentPageIndex].title}
                  onChangeText={(text) => {
                    const updatedForm = { ...form };
                    updatedForm.schema.pages[currentPageIndex].title = text;
                    setForm(updatedForm);
                    setIsDirty(true);
                  }}
                  style={styles.pageTitleInput}
                />
                <Button
                  mode="text"
                  icon="plus"
                  onPress={() => setShowFieldDialog(true)}
                >
                  {t('forms.addField')}
                </Button>
              </View>

              <TextInput
                label={t('forms.pageDescription')}
                value={form.schema.pages[currentPageIndex].description}
                onChangeText={(text) => {
                  const updatedForm = { ...form };
                  updatedForm.schema.pages[currentPageIndex].description = text;
                  setForm(updatedForm);
                  setIsDirty(true);
                }}
                multiline
                numberOfLines={2}
              />

              {/* Fields List */}
              {form.schema.pages[currentPageIndex].elements.length > 0 ? (
                <DraggableFlatList
                  data={form.schema.pages[currentPageIndex].elements}
                  keyExtractor={(item, index) => `field-${index}`}
                  renderItem={({ item, index, drag, isActive }) => (
                    <TouchableOpacity
                      onPress={() => setSelectedField({ ...item, index })}
                      onLongPress={drag}
                      style={[
                        styles.fieldItem,
                        isActive && styles.fieldItemActive,
                        selectedField?.name === item.name && styles.fieldItemSelected,
                      ]}
                    >
                      <View style={styles.fieldItemContent}>
                        <IconButton icon="drag-vertical" size={20} />
                        <View style={styles.fieldInfo}>
                          <Paragraph style={styles.fieldTitle}>
                            {item.title || t('forms.untitledField')}
                          </Paragraph>
                          <Paragraph style={styles.fieldType}>
                            {item.type} • {item.isRequired ? t('forms.required') : t('forms.optional')}
                          </Paragraph>
                        </View>
                        <IconButton
                          icon="delete"
                          size={20}
                          onPress={() => deleteField(index)}
                        />
                      </View>
                    </TouchableOpacity>
                  )}
                  onDragEnd={reorderFields}
                  activationDistance={20}
                />
              ) : (
                <View style={styles.emptyFields}>
                  <Paragraph style={styles.emptyFieldsText}>
                    {t('forms.noFields')}
                  </Paragraph>
                  <Button
                    mode="contained"
                    icon="plus"
                    onPress={() => setShowFieldDialog(true)}
                  >
                    {t('forms.addFirstField')}
                  </Button>
                </View>
              )}
            </Card.Content>
          </Card>
        )}

        {/* Advanced Options */}
        <Card style={styles.advancedCard}>
          <Card.Content>
            <Title style={styles.advancedTitle}>{t('forms.advanced')}</Title>
            <View style={styles.advancedOptions}>
              <Button
                mode="outlined"
                icon="cog"
                onPress={() => setShowLogicDialog(true)}
                style={styles.advancedButton}
              >
                {t('forms.logic')}
              </Button>
              <Button
                mode="outlined"
                icon="translate"
                onPress={() => setShowTranslationDialog(true)}
                style={styles.advancedButton}
              >
                {t('forms.translations')}
              </Button>
              <Button
                mode="outlined"
                icon="shield"
                onPress={() => {/* Navigate to access control */}}
                style={styles.advancedButton}
              >
                {t('forms.accessControl')}
              </Button>
            </View>
          </Card.Content>
        </Card>

        {/* Action Buttons */}
        <View style={styles.actionButtons}>
          <Button
            mode="outlined"
            onPress={() => navigation.goBack()}
            style={styles.actionButton}
          >
            {t('common.cancel')}
          </Button>
          <Button
            mode="contained"
            onPress={() => handleSave(false)}
            disabled={!isDirty}
            loading={loading}
            style={styles.actionButton}
          >
            {t('common.save')}
          </Button>
          {formId && (
            <Button
              mode="outlined"
              icon="content-copy"
              onPress={handleDuplicate}
              style={styles.actionButton}
            >
              {t('forms.duplicate')}
            </Button>
          )}
        </View>
      </View>

      {/* Dialogs */}
      <Portal>
        {/* Add Field Dialog */}
        <Dialog
          visible={showFieldDialog}
          onDismiss={() => setShowFieldDialog(false)}
          style={styles.dialog}
        >
          <Dialog.Title>{t('forms.addField')}</Dialog.Title>
          <Dialog.ScrollArea>{renderFieldTypes()}</Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setShowFieldDialog(false)}>
              {t('common.cancel')}
            </Button>
          </Dialog.Actions>
        </Dialog>

        {/* Field Properties Dialog */}
        {selectedField && (
          <FieldProperties
            visible={!!selectedField}
            field={selectedField}
            onDismiss={() => setSelectedField(null)}
            onSave={(updates) => {
              updateField(selectedField.index, updates);
              setSelectedField(null);
            }}
            formFields={form.schema.pages.flatMap(page => page.elements)}
          />
        )}

        {/* Logic Builder Dialog */}
        <LogicBuilder
          visible={showLogicDialog}
          onDismiss={() => setShowLogicDialog(false)}
          logic={form.logic}
          formFields={form.schema.pages.flatMap(page => page.elements)}
          onSave={(updatedLogic) => {
            setForm({ ...form, logic: updatedLogic });
            setIsDirty(true);
            setShowLogicDialog(false);
          }}
        />

        {/* Translation Editor Dialog */}
        <TranslationEditor
          visible={showTranslationDialog}
          onDismiss={() => setShowTranslationDialog(false)}
          translations={form.translations}
          formFields={form.schema.pages.flatMap(page => page.elements)}
          onSave={(updatedTranslations) => {
            setForm({ ...form, translations: updatedTranslations });
            setIsDirty(true);
            setShowTranslationDialog(false);
          }}
        />

        {/* Preview Dialog */}
        <Dialog
          visible={showPreview}
          onDismiss={() => setShowPreview(false)}
          style={styles.previewDialog}
        >
          <Dialog.Title>{t('forms.preview')}</Dialog.Title>
          <Dialog.ScrollArea style={styles.previewScrollArea}>
            <FormPreview form={form} />
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setShowPreview(false)}>
              {t('common.close')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </Layout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    paddingBottom: 20,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  formHeaderCard: {
    margin: 16,
    elevation: 2,
  },
  formNameInput: {
    marginBottom: 8,
  },
  formMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  pagesContainer: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
  },
  pageTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginRight: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e0e0e0',
  },
  pageTabActive: {
    backgroundColor: '#2196F3',
    borderColor: '#2196F3',
  },
  pageTabText: {
    color: '#666',
  },
  pageTabTextActive: {
    color: '#fff',
  },
  pageCloseButton: {
    margin: 0,
    padding: 0,
    marginLeft: 4,
  },
  addPageButton: {
    marginLeft: 8,
  },
  pageEditorCard: {
    margin: 16,
    elevation: 2,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  pageTitleInput: {
    flex: 1,
    marginRight: 8,
  },
  fieldItem: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 8,
    marginBottom: 8,
    overflow: 'hidden',
  },
  fieldItemActive: {
    backgroundColor: '#f0f0f0',
  },
  fieldItemSelected: {
    borderColor: '#2196F3',
    borderWidth: 2,
  },
  fieldItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
  },
  fieldInfo: {
    flex: 1,
    marginLeft: 8,
  },
  fieldTitle: {
    fontWeight: '500',
    fontSize: 14,
  },
  fieldType: {
    fontSize: 12,
    color: '#666',
  },
  emptyFields: {
    alignItems: 'center',
    padding: 32,
  },
  emptyFieldsText: {
    marginBottom: 16,
    color: '#666',
    textAlign: 'center',
  },
  advancedCard: {
    marginHorizontal: 16,
    marginBottom: 16,
    elevation: 2,
  },
  advancedTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  advancedOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  advancedButton: {
    marginRight: 8,
    marginBottom: 8,
  },
  actionButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 8,
  },
  actionButton: {
    flex: 1,
  },
  dialog: {
    maxHeight: '80%',
  },
  fieldTypesContainer: {
    maxHeight: 400,
  },
  fieldTypesTitle: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
  fieldTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
  },
  fieldTypeButton: {
    width: (width - 64) / 3,
    alignItems: 'center',
    padding: 12,
    marginBottom: 12,
  },
  fieldTypeLabel: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 4,
  },
  previewDialog: {
    width: '90%',
    maxHeight: '90%',
    alignSelf: 'center',
  },
  previewScrollArea: {
    maxHeight: 600,
  },
});